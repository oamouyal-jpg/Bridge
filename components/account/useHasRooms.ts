"use client";

import { useEffect, useState } from "react";
import { deviceRoomIds } from "@/lib/bridge-session";

/** True when this device has at least one saved room (checked after mount). */
export function useHasDeviceRooms() {
  const [has, setHas] = useState(false);
  useEffect(() => setHas(deviceRoomIds().length > 0), []);
  return has;
}
