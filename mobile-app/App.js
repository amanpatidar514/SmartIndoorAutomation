
import React, { useEffect, useState } from 'react';

import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  StyleSheet,
  StatusBar,
  TouchableOpacity,
} from 'react-native';

const API_URL = 'http://10.155.169.200:5000/api/room-status';

const MetricCard = ({ title, value, unit, subtitle, icon }) => (
  <View style={styles.metricCard}>
    <View style={styles.metricHeader}>
      <Text style={styles.metricIcon}>{icon}</Text>
      <Text style={styles.metricTitle}>{title}</Text>
    </View>

    <View style={styles.valueRow}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricUnit}>{unit}</Text>
    </View>

    <Text style={styles.metricSubtitle}>{subtitle}</Text>
  </View>
);

const DeviceCard = ({
  title,
  subtitle,
  icon,
  isOn,
  onToggle,
  automatic,
}) => (
  <View style={styles.deviceCard}>
    <View style={styles.deviceHeader}>
      <View style={styles.deviceIconBox}>
        <Text style={styles.deviceIcon}>{icon}</Text>
      </View>

      <View style={styles.deviceDetails}>
        <Text style={styles.deviceTitle}>{title}</Text>
        <Text style={styles.deviceSubtitle}>{subtitle}</Text>
      </View>

      <View style={[styles.statusBadge, isOn ? styles.onBadge : styles.offBadge]}>
        <Text style={[styles.statusText, isOn ? styles.onText : styles.offText]}>
          {isOn ? 'ON' : 'OFF'}
        </Text>
      </View>
    </View>

    <TouchableOpacity
      style={[
        styles.deviceButton,
        isOn ? styles.turnOffButton : styles.turnOnButton,
        automatic && styles.disabledButton,
      ]}
      onPress={onToggle}
      disabled={automatic}
    >
      <Text style={styles.deviceButtonText}>
        {automatic
          ? 'Controlled Automatically'
          : isOn
            ? `Turn ${title} OFF`
            : `Turn ${title} ON`}
      </Text>
    </TouchableOpacity>
  </View>
);

export default function App() {
  const [mode, setMode] = useState('demo');

  // Demo readings
  const [demoTemperature, setDemoTemperature] = useState(29.6);
  const [demoHumidity] = useState(60.1);
  const [demoOccupancy, setDemoOccupancy] = useState(2);
  const [demoCo2] = useState(425.7);

  // Backend readings
  const [liveReadings, setLiveReadings] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('not_connected');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [apiError, setApiError] = useState('');

  // Device states
  const [fanOn, setFanOn] = useState(true);
  const [acOn, setAcOn] = useState(false);
  const [automaticMode, setAutomaticMode] = useState(false);

  const isLiveMode = mode === 'live';

  // Normalize Flask API response
  const normalizeReadings = (response) => {
    const source =
      response?.data?.data ??
      response?.data ??
      response?.room_status ??
      response;

    if (!source || typeof source !== 'object') {
      throw new Error('The API response does not contain room readings.');
    }

    const findNumber = (keys) => {
      for (const key of keys) {
        const value = source[key];

        if (value !== undefined && value !== null && value !== '') {
          const number = Number(value);

          if (Number.isFinite(number)) {
            return number;
          }
        }
      }

      return null;
    };

    return {
      temperature: findNumber([
        'temperature',
        'temp',
        'temperature_c',
      ]),

      humidity: findNumber([
        'humidity',
        'humidity_percent',
      ]),

      occupancy: findNumber([
        'occupancy',
        'people_count',
        'person_count',
        'people',
      ]),

      co2: findNumber([
        'estimated_co2_ppm',
        'co2_estimated_ppm',
        'estimated_co2',
        'co2_ppm',
        'co2',
      ]),
    };
  };

  // Fetch data from Flask backend
  const fetchLiveData = async () => {
    try {
      const response = await fetch(API_URL, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
      });

      const json = await response.json();

      if (!response.ok) {
        throw new Error(
          json?.message ||
          json?.error ||
          `Server returned HTTP ${response.status}`
        );
      }

      const readings = normalizeReadings(json);

      setLiveReadings(readings);
      setConnectionStatus('connected');
      setLastUpdated(new Date());
      setApiError('');

    } catch (error) {
      setConnectionStatus('disconnected');
      setApiError(
        error.message || 'Unable to connect to the backend.'
      );
    }
  };

  // Fetch immediately and refresh every 3 seconds
  useEffect(() => {
    if (!isLiveMode) return undefined;

    fetchLiveData();

    const intervalId = setInterval(() => {
      fetchLiveData();
    }, 3000);

    return () => clearInterval(intervalId);
  }, [isLiveMode]);

  // Select readings according to current mode
  const displayedTemperature = isLiveMode
    ? liveReadings?.temperature
    : demoTemperature;

  const displayedHumidity = isLiveMode
    ? liveReadings?.humidity
    : demoHumidity;

  const displayedOccupancy = isLiveMode
    ? liveReadings?.occupancy
    : demoOccupancy;

  const displayedCo2 = isLiveMode
    ? liveReadings?.co2
    : demoCo2;

  // Automatic fan and AC control
  useEffect(() => {
    if (!automaticMode) return;

    if (
      typeof displayedTemperature !== 'number' ||
      typeof displayedOccupancy !== 'number'
    ) {
      return;
    }

    const isRoomOccupied = displayedOccupancy > 0;

    setFanOn(
      isRoomOccupied && displayedTemperature >= 28
    );

    setAcOn(
      isRoomOccupied && displayedTemperature >= 30
    );

  }, [
    automaticMode,
    displayedTemperature,
    displayedOccupancy,
  ]);

  // Demo temperature adjustment
  const adjustTemperature = (amount) => {
    setDemoTemperature((previous) =>
      Math.max(
        15,
        Math.min(
          40,
          Number((previous + amount).toFixed(1))
        )
      )
    );
  };

  // Demo occupancy adjustment
  const adjustOccupancy = (amount) => {
    setDemoOccupancy((previous) =>
      Math.max(0, Math.min(20, previous + amount))
    );
  };

  const toggleAutomaticMode = () => {
    setAutomaticMode((previous) => !previous);
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);

    if (nextMode === 'live') {
      setConnectionStatus('connecting');
    } else {
      setConnectionStatus('not_connected');
      setApiError('');
    }
  };

  const formatReading = (value, digits = 1) =>
    typeof value === 'number'
      ? value.toFixed(digits)
      : '--';

  const connectionTitle =
    connectionStatus === 'connected'
      ? 'Backend connected'
      : connectionStatus === 'connecting'
        ? 'Connecting to backend...'
        : connectionStatus === 'disconnected'
          ? 'Backend not connected'
          : 'Demo Mode Active';

  const connectionSubtitle =
    connectionStatus === 'connected'
      ? 'Live readings are being received'
      : connectionStatus === 'connecting'
        ? 'Trying to fetch room readings'
        : connectionStatus === 'disconnected'
          ? apiError || 'Check Flask server and IP address'
          : 'Displaying simulated readings';

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#F5F7FB"
      />

      <ScrollView
        style={styles.container}
        showsVerticalScrollIndicator={false}
      >

        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>EnviroSync</Text>
            <Text style={styles.heading}>Smart Environment</Text>
            <Text style={styles.dateText}>
              Indoor monitoring dashboard
            </Text>
          </View>

          <View style={styles.profileCircle}>
            <Text style={styles.profileText}>ES</Text>
          </View>
        </View>

        {/* Backend status */}
        <View style={styles.connectionCard}>
          <View
            style={[
              styles.statusDot,
              connectionStatus === 'connected' && {
                backgroundColor: '#16A34A',
              },
              connectionStatus === 'disconnected' && {
                backgroundColor: '#F59E0B',
              },
            ]}
          />

          <View style={{ flex: 1 }}>
            <Text style={styles.connectionTitle}>
              {connectionTitle}
            </Text>

            <Text style={styles.connectionSubtitle}>
              {connectionSubtitle}
            </Text>

            {isLiveMode && lastUpdated && connectionStatus === 'connected' ? (
              <Text style={styles.connectionSubtitle}>
                Last updated: {lastUpdated.toLocaleTimeString()}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Mode selector */}
        <View style={styles.modeSelector}>
          <TouchableOpacity
            style={[
              styles.modeSelectorButton,
              !isLiveMode && styles.modeSelectorActive,
            ]}
            onPress={() => switchMode('demo')}
          >
            <Text
              style={[
                styles.modeSelectorText,
                !isLiveMode && styles.modeSelectorActiveText,
              ]}
            >
              Demo Mode
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.modeSelectorButton,
              isLiveMode && styles.modeSelectorActive,
            ]}
            onPress={() => switchMode('live')}
          >
            <Text
              style={[
                styles.modeSelectorText,
                isLiveMode && styles.modeSelectorActiveText,
              ]}
            >
              Live Data
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.demoNotice}>
          {isLiveMode
            ? 'LIVE MODE — Values below are fetched from your Flask backend.'
            : 'DEMO DATA — These values are simulated, not real measurements.'}
        </Text>

        {/* Environment */}
        <Text style={styles.sectionTitle}>
          Room Environment
        </Text>

        <Text style={styles.sectionSubtitle}>
          Monitor your indoor conditions
        </Text>

        <View style={styles.metricsGrid}>
          <MetricCard
            title="Temperature"
            value={formatReading(displayedTemperature)}
            unit="°C"
            subtitle={isLiveMode ? 'From backend' : 'Simulated value'}
            icon="🌡️"
          />

          <MetricCard
            title="Humidity"
            value={formatReading(displayedHumidity)}
            unit="%"
            subtitle={isLiveMode ? 'From backend' : 'Simulated value'}
            icon="💧"
          />

          <MetricCard
            title="Occupancy"
            value={
              typeof displayedOccupancy === 'number'
                ? String(displayedOccupancy)
                : '--'
            }
            unit="people"
            subtitle={isLiveMode ? 'From camera/backend' : 'Simulated value'}
            icon="👥"
          />

          <MetricCard
            title="Estimated CO₂"
            value={formatReading(displayedCo2)}
            unit="ppm"
            subtitle="Estimated, not measured"
            icon="🌿"
          />
        </View>

        {/* CO2 information */}
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>
            CO₂ Estimation Model
          </Text>

          <Text style={styles.infoText}>
            CO₂ is calculated using a simplified mass-balance
            model. No physical CO₂ sensor is connected.
            This value is an estimate, not a measurement.
          </Text>

          <Text style={styles.infoStatus}>
            CALIBRATION: NOT CALIBRATED
          </Text>

          <Text style={styles.infoStatus}>
            STATUS: ESTIMATED — NOT MEASURED
          </Text>
        </View>

        {/* Automation */}
        <Text style={styles.sectionTitle}>
          Automation
        </Text>

        <Text style={styles.sectionSubtitle}>
          Control your indoor environment
        </Text>

        {/* Automatic mode */}
        <View style={styles.modeCard}>
          <View style={styles.modeHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modeTitle}>
                Automatic Mode
              </Text>

              <Text style={styles.modeDescription}>
                Let the system control the fan and AC based
                on the currently selected room readings.
              </Text>
            </View>

            <View
              style={[
                styles.modeBadge,
                automaticMode
                  ? styles.activeModeBadge
                  : styles.manualModeBadge,
              ]}
            >
              <Text
                style={[
                  styles.modeBadgeText,
                  automaticMode
                    ? styles.activeModeText
                    : styles.manualModeText,
                ]}
              >
                {automaticMode ? 'AUTO ON' : 'MANUAL'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.modeButton,
              automaticMode
                ? styles.stopAutoButton
                : styles.startAutoButton,
            ]}
            onPress={toggleAutomaticMode}
          >
            <Text style={styles.modeButtonText}>
              {automaticMode
                ? 'Switch to Manual Mode'
                : 'Enable Automatic Mode'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Demo controls */}
        <View
          style={[
            styles.demoControlsCard,
            isLiveMode && { opacity: 0.5 },
          ]}
        >
          <Text style={styles.demoControlsTitle}>
            Test Automatic Rules
          </Text>

          <Text style={styles.demoControlsDescription}>
            {isLiveMode
              ? 'Switch to Demo Mode to change simulated readings.'
              : 'Change simulated readings to test automation.'}
          </Text>

          <View style={styles.adjustmentRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.adjustmentTitle}>
                Temperature
              </Text>

              <Text style={styles.adjustmentValue}>
                {demoTemperature.toFixed(1)} °C
              </Text>
            </View>

            <TouchableOpacity
              style={styles.adjustButton}
              onPress={() => adjustTemperature(-0.5)}
              disabled={isLiveMode}
            >
              <Text style={styles.adjustButtonText}>−</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.adjustButton}
              onPress={() => adjustTemperature(0.5)}
              disabled={isLiveMode}
            >
              <Text style={styles.adjustButtonText}>+</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.adjustmentRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.adjustmentTitle}>
                Occupancy
              </Text>

              <Text style={styles.adjustmentValue}>
                {demoOccupancy} people
              </Text>
            </View>

            <TouchableOpacity
              style={styles.adjustButton}
              onPress={() => adjustOccupancy(-1)}
              disabled={isLiveMode}
            >
              <Text style={styles.adjustButtonText}>−</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.adjustButton}
              onPress={() => adjustOccupancy(1)}
              disabled={isLiveMode}
            >
              <Text style={styles.adjustButtonText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Cooling Fan */}
        <DeviceCard
          title="Cooling Fan"
          subtitle="Room air circulation"
          icon="🌀"
          isOn={fanOn}
          automatic={automaticMode}
          onToggle={() => setFanOn((previous) => !previous)}
        />

        {/* Air Conditioner */}
        <DeviceCard
          title="Air Conditioner"
          subtitle="Room temperature control"
          icon="❄️"
          isOn={acOn}
          automatic={automaticMode}
          onToggle={() => setAcOn((previous) => !previous)}
        />

        {/* Automation summary */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>
            Automation Summary
          </Text>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              Operating Mode
            </Text>

            <Text style={styles.summaryValue}>
              {automaticMode ? 'AUTOMATIC' : 'MANUAL'}
            </Text>
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              Cooling Fan
            </Text>

            <Text
              style={[
                styles.summaryValue,
                fanOn ? styles.onText : styles.offText,
              ]}
            >
              {fanOn ? 'ON' : 'OFF'}
            </Text>
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              Air Conditioner
            </Text>

            <Text
              style={[
                styles.summaryValue,
                acOn ? styles.onText : styles.offText,
              ]}
            >
              {acOn ? 'ON' : 'OFF'}
            </Text>
          </View>

          <Text style={styles.summaryNote}>
            {automaticMode
              ? 'Automatic rules use the selected room readings. Device states are app-side only.'
              : 'Devices can be controlled manually in the app. Physical hardware control is not connected yet.'}
          </Text>
        </View>

        {/* Automation rules */}
        <View style={styles.rulesCard}>
          <Text style={styles.rulesTitle}>
            Current Automation Rules
          </Text>

          <Text style={styles.ruleText}>
            • Fan ON when temperature is 28°C or above and room is occupied.
          </Text>

          <Text style={styles.ruleText}>
            • AC ON when temperature is 30°C or above and room is occupied.
          </Text>

          <Text style={styles.ruleText}>
            • Both devices OFF when the room is unoccupied.
          </Text>
        </View>

        <Text style={styles.footer}>
          EnviroSync • Smart Indoor Automation
        </Text>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FB',
  },

  container: {
    flex: 1,
    paddingHorizontal: 18,
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 24,
  },

  brand: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: 1,
  },

  heading: {
    fontSize: 25,
    fontWeight: '800',
    color: '#172033',
    marginTop: 5,
  },

  dateText: {
    fontSize: 13,
    color: '#7B8497',
    marginTop: 5,
  },

  profileCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#DBEAFE',
    justifyContent: 'center',
    alignItems: 'center',
  },

  profileText: {
    fontWeight: '800',
    color: '#2563EB',
  },

  connectionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },

  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#2563EB',
    marginRight: 12,
  },

  connectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#172033',
  },

  connectionSubtitle: {
    fontSize: 12,
    color: '#8490A3',
    marginTop: 3,
  },

  demoNotice: {
    fontSize: 10,
    fontWeight: '700',
    color: '#2563EB',
    marginBottom: 24,
    marginLeft: 8,
  },

  modeSelector: {
    flexDirection: 'row',
    backgroundColor: '#E8EDF5',
    borderRadius: 12,
    padding: 4,
    marginBottom: 12,
  },

  modeSelectorButton: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 9,
    alignItems: 'center',
  },

  modeSelectorActive: {
    backgroundColor: '#2563EB',
  },

  modeSelectorText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },

  modeSelectorActiveText: {
    color: '#FFFFFF',
  },

  sectionTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#172033',
  },

  sectionSubtitle: {
    fontSize: 13,
    color: '#8490A3',
    marginTop: 5,
    marginBottom: 15,
  },

  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },

  metricCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    padding: 15,
    marginBottom: 13,
    minHeight: 145,
    borderWidth: 1,
    borderColor: '#EDF0F5',
  },

  metricHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  metricIcon: {
    fontSize: 19,
    marginRight: 7,
  },

  metricTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#737F93',
    flexShrink: 1,
  },

  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 19,
  },

  metricValue: {
    fontSize: 29,
    fontWeight: '800',
    color: '#172033',
  },

  metricUnit: {
    fontSize: 12,
    color: '#8490A3',
    marginLeft: 4,
  },

  metricSubtitle: {
    fontSize: 10,
    color: '#8490A3',
    marginTop: 8,
  },

  infoCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    padding: 17,
    marginTop: 10,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },

  infoTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1E40AF',
  },

  infoText: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 19,
    marginTop: 9,
  },

  infoStatus: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1D4ED8',
    marginTop: 12,
    letterSpacing: 0.5,
  },

  modeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: '#E8EDF5',
  },

  modeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  modeTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#172033',
  },

  modeDescription: {
    fontSize: 12,
    color: '#8490A3',
    lineHeight: 18,
    marginTop: 5,
    paddingRight: 8,
  },

  modeBadge: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
  },

  activeModeBadge: {
    backgroundColor: '#DCFCE7',
  },

  manualModeBadge: {
    backgroundColor: '#F1F5F9',
  },

  modeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },

  activeModeText: {
    color: '#15803D',
  },

  manualModeText: {
    color: '#64748B',
  },

  modeButton: {
    borderRadius: 10,
    padding: 14,
    alignItems: 'center',
    marginTop: 16,
  },

  startAutoButton: {
    backgroundColor: '#2563EB',
  },

  stopAutoButton: {
    backgroundColor: '#475569',
  },

  modeButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  demoControlsCard: {
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },

  demoControlsTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1E40AF',
  },

  demoControlsDescription: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
    marginTop: 5,
    marginBottom: 12,
  },

  adjustmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#DBEAFE',
  },

  adjustmentTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },

  adjustmentValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#172033',
    marginTop: 3,
  },

  adjustButton: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },

  adjustButtonText: {
    fontSize: 23,
    fontWeight: '600',
    color: '#2563EB',
  },

  deviceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EDF0F5',
  },

  deviceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },

  deviceIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },

  deviceIcon: {
    fontSize: 23,
  },

  deviceDetails: {
    flex: 1,
  },

  deviceTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#172033',
  },

  deviceSubtitle: {
    fontSize: 11,
    color: '#8490A3',
    marginTop: 4,
  },

  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },

  onBadge: {
    backgroundColor: '#DCFCE7',
  },

  offBadge: {
    backgroundColor: '#F1F5F9',
  },

  statusText: {
    fontSize: 10,
    fontWeight: '800',
  },

  onText: {
    color: '#15803D',
  },

  offText: {
    color: '#64748B',
  },

  deviceButton: {
    padding: 13,
    borderRadius: 10,
    alignItems: 'center',
  },

  turnOnButton: {
    backgroundColor: '#2563EB',
  },

  turnOffButton: {
    backgroundColor: '#475569',
  },

  disabledButton: {
    backgroundColor: '#94A3B8',
  },

  deviceButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#EDF0F5',
  },

  summaryTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#172033',
    marginBottom: 12,
  },

  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },

  summaryLabel: {
    fontSize: 12,
    color: '#64748B',
  },

  summaryValue: {
    fontSize: 11,
    fontWeight: '800',
    color: '#172033',
  },

  summaryNote: {
    fontSize: 11,
    color: '#8490A3',
    lineHeight: 17,
    marginTop: 12,
  },

  rulesCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginTop: 13,
    borderWidth: 1,
    borderColor: '#EDF0F5',
  },

  rulesTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#172033',
    marginBottom: 10,
  },

  ruleText: {
    fontSize: 11,
    color: '#64748B',
    lineHeight: 19,
    marginTop: 5,
  },

  footer: {
    textAlign: 'center',
    color: '#9AA3B2',
    fontSize: 11,
    marginTop: 22,
    marginBottom: 30,
  },
});
