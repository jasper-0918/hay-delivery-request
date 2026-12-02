"use client";

import { useActionState } from "react";
import { submitDeliveryRequest } from "@/app/actions";
import type { FormValues, SubmitState } from "@/lib/delivery-request";
import { BALE_TYPES } from "@/lib/delivery-rules";
import type { FieldErrors, FormField } from "@/lib/validation";

const EMPTY: FormValues = { name: "", phone: "", zip: "", baleType: "", bales: "" };

// 16px text (text-base) stops iOS from zooming in on focus; py-3 gives a comfortable tap target.
const inputClass =
  "mt-1 block w-full rounded-md border border-neutral-400 px-3 py-3 text-base " +
  "aria-invalid:border-red-700 focus:outline-2 focus:outline-offset-1 focus:outline-neutral-900";

export function DeliveryForm() {
  const [state, formAction, pending] = useActionState<SubmitState, FormData>(submitDeliveryRequest, {
    status: "idle",
  });
  const values = state.status === "idle" ? EMPTY : state.values;
  const errors: FieldErrors = state.status === "invalid" ? state.fieldErrors : {};

  return (
    <>
      <form action={formAction} className="mt-6 space-y-5">
        <TextField name="name" label="Name" autoComplete="name" maxLength={100} values={values} errors={errors} />
        <TextField name="phone" label="Phone" type="tel" autoComplete="tel" values={values} errors={errors} />
        <TextField
          name="zip"
          label="ZIP code"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={5}
          values={values}
          errors={errors}
        />

        <fieldset aria-describedby={errors.baleType ? "baleType-error" : undefined}>
          <legend className="font-medium">Bale type</legend>
          <div className="mt-1 grid grid-cols-2 gap-3">
            {BALE_TYPES.map((type) => (
              <label
                key={type}
                className="flex items-center gap-3 rounded-md border border-neutral-400 px-3 py-3 has-checked:border-neutral-900 has-checked:bg-neutral-100"
              >
                <input
                  type="radio"
                  name="baleType"
                  value={type}
                  required
                  defaultChecked={values.baleType === type}
                  className="size-5"
                />
                {type}
              </label>
            ))}
          </div>
          <FieldError field="baleType" errors={errors} />
        </fieldset>

        <TextField
          name="bales"
          label="Number of bales"
          inputMode="numeric"
          values={values}
          errors={errors}
        />

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-md bg-neutral-900 px-4 py-3 text-base font-medium text-white disabled:opacity-60"
        >
          {pending ? "Sending..." : "Request delivery"}
        </button>
      </form>

      <Result state={state} />
    </>
  );
}

type TextFieldProps = {
  name: Exclude<FormField, "baleType">;
  label: string;
  values: FormValues;
  errors: FieldErrors;
  type?: "text" | "tel";
  inputMode?: "numeric";
  autoComplete?: string;
  maxLength?: number;
};

function TextField({ name, label, values, errors, type = "text", ...inputProps }: TextFieldProps) {
  const error = errors[name];
  return (
    <div>
      <label htmlFor={name} className="font-medium">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required
        defaultValue={values[name]}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className={inputClass}
        {...inputProps}
      />
      <FieldError field={name} errors={errors} />
    </div>
  );
}

function FieldError({ field, errors }: { field: FormField; errors: FieldErrors }) {
  if (!errors[field]) return null;
  return (
    <p id={`${field}-error`} className="mt-1 text-sm text-red-700">
      {errors[field]}
    </p>
  );
}

function Result({ state }: { state: SubmitState }) {
  // The live region is always rendered so screen readers announce the message when it appears.
  return (
    <div aria-live="polite" className="mt-6">
      {state.status === "saved" && (
        <div className="rounded-md border border-neutral-400 p-4">
          <p className="font-medium">Thanks, we have your request.</p>
          <p className="mt-1">{state.message}</p>
        </div>
      )}
      {state.status === "error" && (
        <div role="alert" className="rounded-md border border-red-700 p-4 text-red-700">
          {state.message}
        </div>
      )}
      {state.status === "invalid" && (
        <p className="text-sm text-red-700">Please fix the highlighted fields.</p>
      )}
    </div>
  );
}
