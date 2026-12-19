"use client";

import React from "react";
import type { AiErrorResponse } from "@/types";

interface StatusBannerProps {
  errorState: AiErrorResponse | null;
  notice: string | null;
}

export function StatusBanner({ errorState, notice }: StatusBannerProps) {
  if (errorState) {
    return (
      <div className="banner banner-error" role="alert">
        <strong>Error:</strong> {errorState.error}
        {errorState.hint && <div style={{ marginTop: 4 }}>{errorState.hint}</div>}
      </div>
    );
  }
  if (notice) {
    return (
      <div className="banner banner-ok" role="status">
        {notice}
      </div>
    );
  }
  return null;
}
