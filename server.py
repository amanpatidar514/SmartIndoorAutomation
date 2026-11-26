
from flask import Flask, request, jsonify
from datetime import datetime
import math
import time

app = Flask(__name__)

# Latest received data
latest_reading = None
latest_occupancy = 0

# Room configuration (metres)
ROOM_LENGTH_M = 8.0
ROOM_WIDTH_M = 7.0
ROOM_HEIGHT_M = 7.0
ROOM_VOLUME_M3 = ROOM_LENGTH_M * ROOM_WIDTH_M * ROOM_HEIGHT_M

# CO2 estimation assumptions
OUTDOOR_CO2_PPM = 420.0
CO2_GENERATION_M3_PER_HOUR_PER_PERSON = 0.018
ASSUMED_VENTILATION_ACH = 0.5

# CO2 estimation state
estimated_co2_ppm = OUTDOOR_CO2_PPM
last_co2_update = time.monotonic()
last_co2_updated_at = datetime.now().astimezone().isoformat()


def update_estimated_co2(occupancy):
    global estimated_co2_ppm, last_co2_update, last_co2_updated_at

    now = time.monotonic()
    elapsed_hours = (now - last_co2_update) / 3600.0
    last_co2_update = now

    # Prevent large jumps after long pauses
    elapsed_hours = min(elapsed_hours, 1.0)

    ach = ASSUMED_VENTILATION_ACH
    generation = (
        max(0, occupancy)
        * CO2_GENERATION_M3_PER_HOUR_PER_PERSON
    )

    if ach > 0:
        decay = math.exp(-ach * elapsed_hours)

        equilibrium_excess = (
            generation / (ach * ROOM_VOLUME_M3) * 1_000_000
        )

        estimated_co2_ppm = (
            OUTDOOR_CO2_PPM
            + (estimated_co2_ppm - OUTDOOR_CO2_PPM) * decay
            + equilibrium_excess * (1 - decay)
        )
    else:
        estimated_co2_ppm += (
            generation / ROOM_VOLUME_M3
            * 1_000_000 * elapsed_hours
        )

    last_co2_updated_at = datetime.now().astimezone().isoformat()

    return round(estimated_co2_ppm, 1)


# ESP32 sends temperature and humidity here
@app.route("/sensor-data", methods=["POST"])
def receive_sensor_data():
    global latest_reading

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON data"}), 400

    temperature = data.get("temperature")
    humidity = data.get("humidity")

    if temperature is None or humidity is None:
        return jsonify({"error": "Missing sensor readings"}), 400

    try:
        temperature = float(temperature)
        humidity = float(humidity)
    except (TypeError, ValueError):
        return jsonify({"error": "Readings must be numeric"}), 400

    if not (-40 <= temperature <= 80):
        return jsonify({"error": "Invalid temperature"}), 400

    if not (0 <= humidity <= 100):
        return jsonify({"error": "Invalid humidity"}), 400

    latest_reading = {
        "temperature": temperature,
        "humidity": humidity,
        "timestamp": datetime.now().astimezone().isoformat()
    }

    print("\n--- Latest ESP32 Sensor Reading ---")
    print(f"Temperature: {temperature:.1f} °C")
    print(f"Humidity: {humidity:.1f} %")
    print(f"Time: {latest_reading['timestamp']}")

    return jsonify({"status": "received"}), 200


# Return latest sensor reading
@app.route("/api/sensor-data", methods=["GET"])
def get_sensor_data():
    if latest_reading is None:
        return jsonify({
            "status": "waiting_for_sensor",
            "message": "No sensor data received yet"
        }), 503

    return jsonify({
        "status": "success",
        "data": latest_reading
    }), 200


# Return combined room status
@app.route("/api/room-status", methods=["GET"])
def get_room_status():

    if latest_reading is None:
        return jsonify({
            "status": "waiting_for_sensor",
            "message": "No sensor data received yet"
        }), 503

    # Update CO2 estimate using latest occupancy
    co2_estimate = update_estimated_co2(latest_occupancy)

    return jsonify({
        "status": "success",
        "data": {
            "temperature": latest_reading["temperature"],
            "humidity": latest_reading["humidity"],
            "occupancy": latest_occupancy,
            "timestamp": latest_reading["timestamp"],
            "estimated_co2_ppm": co2_estimate,
            "co2_status": "estimated_not_measured",
            "co2_updated_at": last_co2_updated_at,
            "co2_model": {
                "method": "simplified_mass_balance",
                "measured": False,
                "room_volume_m3": ROOM_VOLUME_M3,
                "outdoor_baseline_ppm": OUTDOOR_CO2_PPM,
                "ventilation_air_changes_per_hour": ASSUMED_VENTILATION_ACH,
                "generation_m3_per_hour_per_person":
                    CO2_GENERATION_M3_PER_HOUR_PER_PERSON,
                "calibration_status": "not_calibrated",
                "limitations": [
                    "CO2 is estimated, not measured",
                    "Ventilation rate is an assumption",
                    "Per-person CO2 generation is an assumption",
                    "Outdoor CO2 baseline is an assumption"
                ]
            }
        }
    }), 200


# Receive occupancy from the computer vision system
@app.route("/occupancy", methods=["POST"])
def receive_occupancy():
    global latest_occupancy

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "Invalid JSON data"}), 400

    occupancy = data.get("occupancy")

    if isinstance(occupancy, bool):
        return jsonify({"error": "Occupancy must be an integer"}), 400

    try:
        numeric_occupancy = float(occupancy)
    except (TypeError, ValueError):
        return jsonify({"error": "Occupancy must be numeric"}), 400

    if not numeric_occupancy.is_integer():
        return jsonify({"error": "Occupancy must be a whole number"}), 400

    occupancy = int(numeric_occupancy)

    if not 0 <= occupancy <= 500:
        return jsonify({"error": "Occupancy must be between 0 and 500"}), 400

    # Update using previous occupancy before changing it
    update_estimated_co2(latest_occupancy)

    latest_occupancy = occupancy

    co2_estimate = update_estimated_co2(latest_occupancy)

    print(f"Latest occupancy: {latest_occupancy} people")
    print(f"Estimated CO2: {co2_estimate} ppm (not measured)")

    return jsonify({
        "status": "received",
        "occupancy": latest_occupancy,
        "estimated_co2_ppm": co2_estimate,
        "co2_status": "estimated_not_measured"
    }), 200


# Return current occupancy
@app.route("/api/occupancy", methods=["GET"])
def get_occupancy():
    return jsonify({
        "status": "success",
        "data": {
            "occupancy": latest_occupancy
        }
    }), 200


# Backend health check
@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "running",
        "service": "Smart Indoor Automation API"
    }), 200


if __name__ == "__main__":
    print("Smart Indoor Automation API starting...")
    print(f"Room volume: {ROOM_VOLUME_M3} m³")
    app.run(host="0.0.0.0", port=5000, debug=False)
