import React from "react";
import { QRCodeSVG } from "qrcode.react";
import { Printer, X } from "lucide-react";
import type { Asset } from "../api/types";

interface QrCodeModalProps {
  asset: Asset | null;
  onClose: () => void;
}

export const QrCodeModal: React.FC<QrCodeModalProps> = ({ asset, onClose }) => {
  if (!asset) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl border border-slate-200">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="text-base font-semibold text-slate-900">QR / Barcode Asset Tag</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center text-center">
          <div className="rounded-xl border-2 border-slate-900 p-4 bg-white">
            <QRCodeSVG value={asset.qr_payload} size={176} level="M" includeMargin />
          </div>
          <p className="mt-3 font-mono text-sm font-bold text-slate-900">{asset.asset_code}</p>
          <p className="text-xs text-slate-600 mt-0.5">{asset.name}</p>
          <p className="mt-2 rounded bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-700">
            Payload: {asset.qr_payload}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Dept: {asset.owner_department} • {asset.location?.code || `LOC-${asset.location_id}`}
          </p>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rail-navy px-3.5 py-2 text-xs font-medium text-white hover:bg-rail-steel"
          >
            <Printer className="h-4 w-4" />
            Print Tag
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
