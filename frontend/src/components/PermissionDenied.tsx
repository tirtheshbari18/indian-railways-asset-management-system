import React from "react";
import { Lock } from "lucide-react";

export const PermissionDenied: React.FC<{ message?: string }> = ({ message }) => (
  <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center">
    <Lock className="mx-auto h-8 w-8 text-rose-600 mb-2" />
    <h3 className="text-sm font-semibold text-rose-900">Permission Denied</h3>
    <p className="mt-1 text-xs text-rose-700">
      {message || "Your current role does not have permission to view or perform this action."}
    </p>
  </div>
);
