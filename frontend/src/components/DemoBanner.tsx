import React from "react";
import { ShieldAlert } from "lucide-react";

export const DemoBanner: React.FC = () => (
  <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-950 flex items-center gap-2">
    <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" />
    <span>
      <strong>Synthetic Demonstration Environment:</strong> Seeded assets, locations, coordinates,
      and costs are non-official demo records. Asset record-keeping and maintenance-planning tool
      only — does not control or configure railway equipment.
    </span>
  </div>
);
