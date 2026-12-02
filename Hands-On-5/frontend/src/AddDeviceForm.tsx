import { useState, type FormEvent } from "react";

import {
  createDevice,
  type Device,
  type DeviceStatus,
  type DeviceType,
} from "./services/devices";

interface AddDeviceFormProps {
  onClose: () => void;
  onRegistered: (device: Device) => void;
}

function isValidIpAddress(value: string): boolean {
  const address = value.trim();
  if (address.includes("%")) return false;

  if (address.includes(":")) {
    try {
      const hostname = new URL(`http://[${address}]/`).hostname;
      return hostname.startsWith("[") && hostname.endsWith("]");
    } catch {
      return false;
    }
  }

  const octets = address.split(".");
  return (
    octets.length === 4 &&
    octets.every(
      (octet) =>
        /^(0|[1-9]\d{0,2})$/.test(octet) && Number(octet) <= 255,
    )
  );
}

function isDeviceStatus(value: string): value is DeviceStatus {
  return value === "online" || value === "offline";
}

function isDeviceType(value: string): value is DeviceType {
  return value === "router" || value === "switch" || value === "server";
}

export default function AddDeviceForm({
  onClose,
  onRegistered,
}: AddDeviceFormProps) {
  const [name, setName] = useState("");
  const [deviceType, setDeviceType] = useState<DeviceType>("router");
  const [ipAddress, setIpAddress] = useState("");
  const [status, setStatus] = useState<DeviceStatus>("online");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedIpAddress = ipAddress.trim();

    if (!trimmedName) {
      setError("Device name is required.");
      return;
    }
    if (!isValidIpAddress(trimmedIpAddress)) {
      setError("Enter a valid IPv4 or IPv6 address.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const device = await createDevice({
        name: trimmedName,
        device_type: deviceType,
        ip_address: trimmedIpAddress,
        status,
      });
      onRegistered(device);
    } catch (cause: unknown) {
      setError(
        cause instanceof TypeError
          ? "Could not reach the API. Check that FastAPI is running."
          : cause instanceof Error
            ? cause.message
            : "An unexpected error occurred.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="dialog-backdrop">
      <section
        aria-labelledby="add-device-title"
        aria-modal="true"
        className="device-dialog"
        role="dialog"
      >
        <div className="device-dialog__heading">
          <div>
            <p className="eyebrow">DEVICE MANAGEMENT</p>
            <h2 id="add-device-title">Add Device</h2>
            <p>Register a device in your network inventory.</p>
          </div>
          <button
            aria-label="Close form"
            className="icon-button"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>

        <form className="device-form" onSubmit={handleSubmit}>
          <label>
            Device Name
            <input
              autoFocus
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Chennai Router"
              required
              value={name}
            />
          </label>

          <label>
            Device Type
            <select
              onChange={(event) => {
                if (isDeviceType(event.target.value)) setDeviceType(event.target.value);
              }}
              value={deviceType}
            >
              <option value="router">Router</option>
              <option value="switch">Switch</option>
              <option value="server">Server</option>
            </select>
          </label>

          <label>
            IP Address
            <input
              autoComplete="off"
              onChange={(event) => setIpAddress(event.target.value)}
              placeholder="e.g. 192.168.1.10"
              required
              value={ipAddress}
            />
          </label>

          <label>
            Status
            <select
              onChange={(event) => {
                if (isDeviceStatus(event.target.value)) setStatus(event.target.value);
              }}
              value={status}
            >
              <option value="online">Online</option>
              <option value="offline">Offline</option>
            </select>
          </label>

          {error && <p className="form-error" role="alert">{error}</p>}

          <div className="device-form__actions">
            <button
              className="button button--secondary"
              disabled={submitting}
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button className="button button--primary" disabled={submitting} type="submit">
              {submitting ? "Registering…" : "Register Device"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
