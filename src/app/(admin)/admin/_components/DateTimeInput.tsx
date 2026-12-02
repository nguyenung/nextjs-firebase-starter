"use client";

import { X } from "lucide-react";
import { useState } from "react";

type Props = {
  /** Form field name; submitted as a datetime-local value ("2026-12-01T00:00"), or "" when no date is set. */
  name: string;
  label: string;
  /** "YYYY-MM-DDTHH:mm" or "" for none. */
  defaultValue: string;
  /** Time filled in when a date is picked; "00:00" for a start, "23:59" for an end. */
  defaultTime: string;
};

const inputClasses = "h-9 rounded-md border border-foreground/20 bg-background px-3 text-sm";

/**
 * A date and a time in two inputs, joined into one field on submit. A native datetime-local picker
 * fills in the current time, which is rarely what an admin wants; here a picked date starts at
 * `defaultTime`, and the time can still be changed. Clearing the date clears the whole value.
 */
export function DateTimeInput({ name, label, defaultValue, defaultTime }: Props) {
  const [initialDate, initialTime] = defaultValue ? defaultValue.split("T") : ["", ""];
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime || defaultTime);

  return (
    <div>
      <label htmlFor={`${name}-date`} className="block text-sm">
        {label}
      </label>
      <input type="hidden" name={name} value={date ? `${date}T${time || defaultTime}` : ""} />
      <div className="mt-1 flex items-center gap-2">
        <input
          id={`${name}-date`}
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className={`${inputClasses} min-w-0 flex-1`}
        />
        <input
          type="time"
          aria-label={`${label}: giờ`}
          value={time}
          onChange={(event) => setTime(event.target.value)}
          disabled={!date}
          className={`${inputClasses} w-28 disabled:opacity-50`}
        />
        <button
          type="button"
          onClick={() => {
            setDate("");
            setTime(defaultTime);
          }}
          disabled={!date}
          aria-label={`Xoá ${label.toLowerCase()}`}
          className="rounded-md p-1.5 text-foreground/60 hover:bg-foreground/5 disabled:invisible"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
