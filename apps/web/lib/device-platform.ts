import type { DeviceAuthRequest } from "@/lib/device-auth-api";

// Device ids start with their platform; web browsers register themselves since DV-05.
export function devicePlatform(request: DeviceAuthRequest): "ios" | "android" | "web" {
  const id = request.deviceId.toLowerCase();
  return id.startsWith("web") ? "web" : id.startsWith("ios") ? "ios" : "android";
}
