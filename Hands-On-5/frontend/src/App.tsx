import { useEffect, useRef, useState } from "react";

import AddDeviceForm from "./AddDeviceForm";
import {
  fetchDevices,
  type Device,
  type DeviceStatus,
  type DeviceType,
} from "./services/devices";

function isOnline(status: string): boolean {
  return status.trim().toLowerCase() === "online";
}

function isDeviceStatus(value: string): value is DeviceStatus {
  return value === "online" || value === "offline";
}

function isDeviceType(value: string): value is DeviceType {
  return value === "router" || value === "switch" || value === "server";
}

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "blue" | "green" | "red";
}) {
  return (
    <article className={`summary-card summary-card--${tone}`}>
      <div className="summary-card__top">
        <span className="summary-card__label">{label}</span>
        <span aria-hidden="true" className="summary-card__dot" />
      </div>
      <p className="summary-card__value">{value}</p>
      <span className="summary-card__caption">Current inventory</span>
    </article>
  );
}

export default function App() {
  const [allDevices, setAllDevices] = useState<Device[]>([]);
  const [devices, setDevices] = useState<Device[]>([]);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [filteredLoading, setFilteredLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState<string | null>(null);
  const [filteredError, setFilteredError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<DeviceStatus | "all">("all");
  const [deviceTypeFilter, setDeviceTypeFilter] = useState<DeviceType | "all">("all");
  const [refreshKey, setRefreshKey] = useState(0);
  const [showAddDevice, setShowAddDevice] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const allDevicesRef = useRef<Device[]>([]);
  const hasFilters =
    Boolean(debouncedSearch) || statusFilter !== "all" || deviceTypeFilter !== "all";
  const hasFiltersRef = useRef(hasFilters);
  hasFiltersRef.current = hasFilters;

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    const controller = new AbortController();
    setInventoryLoading(true);
    setInventoryError(null);

    fetchDevices(undefined, controller.signal)
      .then((result) => {
        allDevicesRef.current = result;
        setAllDevices(result);
        if (!hasFiltersRef.current) setDevices(result);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setInventoryError(
          cause instanceof Error ? cause.message : "An unexpected error occurred.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setInventoryLoading(false);
      });

    return () => controller.abort();
  }, [refreshKey]);

  useEffect(() => {
    if (searchText.trim() !== debouncedSearch) {
      setFilteredLoading(false);
      return;
    }

    if (!hasFilters) {
      setDevices(allDevicesRef.current);
      setFilteredError(null);
      setFilteredLoading(false);
      return;
    }

    const controller = new AbortController();
    setFilteredLoading(true);
    setFilteredError(null);

    fetchDevices(
      {
        search: debouncedSearch || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        device_type: deviceTypeFilter === "all" ? undefined : deviceTypeFilter,
      },
      controller.signal,
    )
      .then(setDevices)
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setFilteredError(
          cause instanceof Error ? cause.message : "An unexpected error occurred.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setFilteredLoading(false);
      });

    return () => controller.abort();
  }, [
    debouncedSearch,
    deviceTypeFilter,
    hasFilters,
    refreshKey,
    searchText,
    statusFilter,
  ]);

  const onlineCount = allDevices.filter((device) => isOnline(device.status)).length;
  const offlineCount = allDevices.filter(
    (device) => device.status.trim().toLowerCase() === "offline",
  ).length;
  const loading =
    inventoryLoading || filteredLoading || searchText.trim() !== debouncedSearch;
  const error = filteredError ?? inventoryError;

  function handleRegistered(device: Device) {
    setShowAddDevice(false);
    setSuccessMessage(`${device.name} was added to the inventory.`);
    setRefreshKey((current) => current + 1);
  }

  function handleClearFilters() {
    setSearchText("");
    setDebouncedSearch("");
    setStatusFilter("all");
    setDeviceTypeFilter("all");
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="NetPulse home">
          <span aria-hidden="true" className="brand__mark">
            <span />
            <span />
            <span />
          </span>
          <span>NetPulse</span>
        </a>
        <div className="topbar__meta">
          <span className="live-indicator" />
          <span>Network overview</span>
        </div>
      </header>

      <section aria-labelledby="page-title" className="dashboard">
        <div className="page-heading">
          <div>
            <p className="eyebrow">DEVICE MANAGEMENT</p>
            <h1 id="page-title">Network overview</h1>
            <p className="page-heading__description">
              A clear view of the devices connected across your network.
            </p>
          </div>
          <button
            className="button button--primary add-device-button"
            onClick={() => setShowAddDevice(true)}
            type="button"
          >
            <span aria-hidden="true">+</span>
            Add Device
          </button>
        </div>

        {successMessage && (
          <div className="success-message" role="status">
            <span>{successMessage}</span>
            <button
              aria-label="Dismiss success message"
              className="icon-button"
              onClick={() => setSuccessMessage(null)}
              type="button"
            >
              ×
            </button>
          </div>
        )}

        <section aria-label="Device summary" className="summary-grid">
          <SummaryCard label="Total Devices" value={allDevices.length} tone="blue" />
          <SummaryCard label="Online Devices" value={onlineCount} tone="green" />
          <SummaryCard label="Offline Devices" value={offlineCount} tone="red" />
        </section>

        <section aria-labelledby="inventory-title" className="inventory-panel">
          <div className="inventory-panel__heading">
            <div>
              <h2 id="inventory-title">Device inventory</h2>
              <p>All registered devices in your network</p>
            </div>
            <span className="device-count">
              {devices.length} {hasFilters ? "matches" : "devices"}
            </span>
          </div>

          <div aria-label="Device filters" className="filter-bar">
            <label className="search-field">
              <span>Search</span>
              <input
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search name or IP address"
                type="search"
                value={searchText}
              />
            </label>
            <label className="filter-field">
              <span>Status</span>
              <select
                onChange={(event) => {
                  const value = event.target.value;
                  setStatusFilter(value === "all" || isDeviceStatus(value) ? value : "all");
                }}
                value={statusFilter}
              >
                <option value="all">All</option>
                <option value="online">Online</option>
                <option value="offline">Offline</option>
              </select>
            </label>
            <label className="filter-field">
              <span>Device Type</span>
              <select
                onChange={(event) => {
                  const value = event.target.value;
                  setDeviceTypeFilter(value === "all" || isDeviceType(value) ? value : "all");
                }}
                value={deviceTypeFilter}
              >
                <option value="all">All</option>
                <option value="router">Router</option>
                <option value="switch">Switch</option>
                <option value="server">Server</option>
              </select>
            </label>
            <button
              className="button button--secondary clear-filters"
              disabled={!hasFilters && !searchText.trim()}
              onClick={handleClearFilters}
              type="button"
            >
              Clear Filters
            </button>
          </div>

          {loading ? (
            <div className="state-message" role="status">Loading devices…</div>
          ) : error ? (
            <div className="state-message state-message--error" role="alert">
              <strong>Couldn’t load the device inventory.</strong>
              <span>{error}</span>
            </div>
          ) : devices.length === 0 ? (
            <div className="state-message" role="status">
              {hasFilters
                ? "No devices match your search and filters."
                : "No devices registered yet. Add your first device to get started."}
            </div>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Device ID</th>
                    <th scope="col">Device Name</th>
                    <th scope="col">Device Type</th>
                    <th scope="col">IP Address</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {devices.map((device) => {
                    const online = isOnline(device.status);
                    return (
                      <tr key={String(device.device_id)}>
                        <td className="device-id">#{device.device_id}</td>
                        <td className="device-name">{device.name}</td>
                        <td><span className="type-label">{device.device_type}</span></td>
                        <td className="ip-address">{device.ip_address}</td>
                        <td>
                          <span className={`status-badge ${online ? "status-badge--online" : "status-badge--offline"}`}>
                            <span className="status-badge__dot" />
                            {device.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <footer className="page-footer">
          NetPulse <span>·</span> Network device monitoring
        </footer>
      </section>

      {showAddDevice && (
        <AddDeviceForm
          onClose={() => setShowAddDevice(false)}
          onRegistered={handleRegistered}
        />
      )}
    </main>
  );
}
