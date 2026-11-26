
import cv2
import json
import time
import urllib.request
import urllib.error
from ultralytics import YOLO

# Load the same YOLO model used by your existing detection program
model = YOLO("yolo26n.pt")

# Flask backend running on this laptop
API_URL = "http://127.0.0.1:5000/occupancy"

# Open the laptop webcam
cap = cv2.VideoCapture(0)

if not cap.isOpened():
    print("ERROR: Could not open webcam.")
    print("Close other programs using the camera and try again.")
    raise SystemExit(1)

last_sent_time = 0
last_sent_occupancy = None
SEND_INTERVAL = 2  # Send an update every 2 seconds


def send_occupancy(count):
    """Send the current person count to the Flask backend."""
    payload = json.dumps({"occupancy": count}).encode("utf-8")

    request = urllib.request.Request(
        API_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST"
    )

    try:
        with urllib.request.urlopen(request, timeout=2) as response:
            if response.status == 200:
                print(f"Backend updated: {count} people")
                return True

    except (urllib.error.URLError, TimeoutError) as error:
        print(f"Could not send occupancy to backend: {error}")

    return False


print("YOLO occupancy integration started.")
print("Press Q in the camera window to stop.")

try:
    while True:
        success, frame = cap.read()

        if not success:
            print("Could not read a frame from the webcam.")
            break

        # Track objects and detect people
        results = model.track(
            source=frame,
            persist=True,
            tracker="bytetrack.yaml",
            conf=0.40,
            verbose=False
        )

        result = results[0]
        occupancy = 0

        if result.boxes is not None:
            for class_id in result.boxes.cls.tolist():
                class_name = model.names[int(class_id)]

                if class_name == "person":
                    occupancy += 1

        # Display detections and the current occupancy
        annotated_frame = result.plot()

        cv2.putText(
            annotated_frame,
            f"Occupancy: {occupancy}",
            (20, 40),
            cv2.FONT_HERSHEY_SIMPLEX,
            1,
            (0, 255, 0),
            2
        )

        cv2.imshow("Smart Indoor Automation - Occupancy", annotated_frame)

        # Send updates periodically, and immediately when the count changes
        current_time = time.monotonic()
        count_changed = occupancy != last_sent_occupancy
        interval_elapsed = current_time - last_sent_time >= SEND_INTERVAL

        if count_changed or interval_elapsed:
            if send_occupancy(occupancy):
                last_sent_occupancy = occupancy
                last_sent_time = current_time

        if cv2.waitKey(1) & 0xFF == ord("q"):
            break

finally:
    cap.release()
    cv2.destroyAllWindows()
    print("Webcam released. Occupancy integration stopped.")
