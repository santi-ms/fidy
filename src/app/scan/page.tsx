import { Scanner } from "./scanner";

import { publicEnv } from "@/lib/env";

export const metadata = { title: `Escanear · ${publicEnv.brandName}` };

export default function ScanPage() {
  return <Scanner />;
}
