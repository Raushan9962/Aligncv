import React from 'react';
import { Check } from 'lucide-react';

export default function WizardStepper({ step, setStep }) {
  const steps = ['Resume & profile', 'Job description', 'Match analysis', 'Review & export'];
  return (
    <div className="mb-6 flex items-center px-1 sm:px-4">
      {steps.map((label, index) => {
        const value = index + 1;
        const state = value < step ? 'done' : value === step ? 'active' : 'idle';
        return (
          <React.Fragment key={label}>
            <button
              disabled={value > step}
              onClick={() => setStep(value)}
              className={`flex shrink-0 items-center gap-2.5 disabled:cursor-default ${
                state === 'done' ? 'text-emerald-700' : state === 'active' ? 'text-violet-700' : 'text-slate-400'
              }`}
            >
              <span
                className={`grid h-8 w-8 place-items-center rounded-full border text-[11px] font-bold transition ${
                  state === 'done'
                    ? 'border-emerald-200 bg-emerald-50'
                    : state === 'active'
                      ? 'border-violet-500 bg-violet-500 text-white shadow-sm'
                      : 'border-slate-200 bg-white'
                }`}
              >
                {state === 'done' ? <Check size={15} /> : value}
              </span>
              <span className="hidden text-[10px] font-semibold md:block">{label}</span>
            </button>
            {index < steps.length - 1 && (
              <div className={`mx-2 h-px min-w-4 flex-1 sm:mx-4 ${value < step ? 'bg-emerald-200' : 'bg-slate-200'}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
