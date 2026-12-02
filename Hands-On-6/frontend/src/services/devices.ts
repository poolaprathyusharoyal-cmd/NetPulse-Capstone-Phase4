export interface Device {
  device_id: number | string;
  name: string;
  device_type: string;
  ip_address: string;
  status: string;
}

export type DeviceType = "router" | "switch" | "server";
export type DeviceStatus = "online" | "offline";

export interface DeviceFilters {
  search?: string;
  status?: DeviceStatus;
  device_type?: DeviceType;
}

export interface DeviceCreateInput {
  name: string;
  device_type: DeviceType;
  ip_address: string;
  status: DeviceStatus;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isDevice(value: unknown): value is Device {
  return (
    isRecord(value) &&
    (typeof value.device_id === "number" || typeof value.device_id === "string") &&
    typeof value.name === "string" &&
    typeof value.device_type === "string" &&
    typeof value.ip_address === "string" &&
    typeof value.status === "string"
  );
}

async function errorMessage(response: Response): Promise<string> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch (cause: unknown) {
    if (cause instanceof SyntaxError) {
      return `Request failed (HTTP ${response.status}).`;
    }
    throw cause;
  }

  if (!isRecord(payload)) {
    return `Request failed (HTTP ${response.status}).`;
  }

  if (typeof payload.detail === "string") {
    return payload.detail;
  }

  if (Array.isArray(payload.detail)) {
    const messages = payload.detail.flatMap((item) => {
      if (!isRecord(item) || typeof item.msg !== "string") return [];
      const location = Array.isArray(item.loc)
        ? item.loc.filter((part): part is string => typeof part === "string")
        : [];
      const field = location.at(-1);
      return [field ? `${field}: ${item.msg}` : item.msg];
    });
    if (messages.length > 0) return messages.join(" ");
  }

  return `Request failed (HTTP ${response.status}).`;
}

export async function fetchDevices(
  filters?: DeviceFilters,
  signal?: AbortSignal,
): Promise<Device[]> {
  const query = new URLSearchParams();
  const search = filters?.search?.trim();
  if (search) query.set("search", search);
  if (filters?.status) query.set("status", filters.status);
  if (filters?.device_type) query.set("device_type", filters.device_type);

  const queryString = query.toString();
  const url = queryString ? `/devices?${queryString}` : "/devices";
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }

  const payload: unknown = await response.json();
  if (!Array.isArray(payload) || !payload.every(isDevice)) {
    throw new Error("The devices API returned data in an unexpected format.");
  }

  return payload;
}

export async function createDevice(input: DeviceCreateInput): Promise<Device> {
  const response = await fetch("/devices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response));
  }

  const payload: unknown = await response.json();
  if (!isDevice(payload)) {
    throw new Error("The devices API returned data in an unexpected format.");
  }

  return payload;
}
