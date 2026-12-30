import React from 'react';
import { CheckCircle2, Loader2, Circle, Sparkles } from 'lucide-react';

export default function ImportProgress({ fileName, uploadPercent, stage, aiConfigured }) {
  const steps = [
    {
      id: 'uploading',
      label: `Uploading "${fileName}"`,
      detail: uploadPercent < 100 ? `${uploadPercent}% transferred` : 'File received by server'
    },
    {
      id: 'parsing',
      label: 'Parsing document structure & rows',
      detail: 'Reading sheets, headers, quoted values, or PDF text layer'
    },
    {
      id: 'extracting',
      label: aiConfigured ? 'AI field mapping & normalization' : 'Deterministic column mapping',
      detail: aiConfigured
        ? 'Identifying specs, variants, categories, and missing fields'
        : 'Matching supplier column headers to TechBazaar product fields'
    },
    {
      id: 'validating',
      label: 'Validating schema & checking duplicates',
      detail: 'Checking required fields, pricing sanity, and catalog SKU collisions'
    }
  ];

  const stageOrder = ['uploading', 'parsing', 'extracting', 'validating'];
  const currentIdx = Math.max(0, stageOrder.indexOf(stage));

  return (
    <div className="py-10 max-w-xl mx-auto space-y-6">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[#0A0A0A] text-white flex items-center justify-center shadow-md">
          <Sparkles className="w-5 h-5 text-accent animate-pulse" />
        </div>
        <h3 className="text-base font-mono uppercase font-bold tracking-tight text-[#0A0A0A]">
          Analyzing Supplier Catalog
        </h3>
        <p className="text-xs text-[#6B6B6B]">
          Validating fields and checking catalog duplicates. Temporary uploads are removed automatically.
        </p>
      </div>

      {/* Upload progress bar */}
      <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-2">
        <div className="flex justify-between items-center text-xs font-mono">
          <span className="text-[#6B6B6B] font-medium">Upload Transfer</span>
          <span className="font-bold text-[#0A0A0A]">{uploadPercent}%</span>
        </div>
        <div className="h-2 rounded-full bg-neutral-200 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#0A0A0A] transition-all duration-300"
            style={{ width: `${uploadPercent}%` }}
          />
        </div>
      </div>

      {/* Stage checklist */}
      <div className="space-y-2.5">
        {steps.map((step, idx) => {
          const isDone = idx < currentIdx;
          const isActive = idx === currentIdx;
          return (
            <div
              key={step.id}
              className={`p-3.5 rounded-xl border flex items-start gap-3 transition-all ${
                isActive
                  ? 'bg-white border-[#0A0A0A] shadow-sm'
                  : isDone
                  ? 'bg-emerald-50/40 border-emerald-200'
                  : 'bg-neutral-50/60 border-neutral-200/70'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isDone ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                ) : isActive ? (
                  <Loader2 className="w-4 h-4 text-[#0A0A0A] animate-spin" />
                ) : (
                  <Circle className="w-4 h-4 text-neutral-300" />
                )}
              </div>
              <div className="min-w-0">
                <div
                  className={`text-xs font-mono font-semibold ${
                    isDone || isActive ? 'text-[#0A0A0A]' : 'text-neutral-400'
                  }`}
                >
                  {step.label}
                </div>
                <div className="text-[11px] text-[#6B6B6B] mt-0.5">{step.detail}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
