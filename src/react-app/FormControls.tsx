import { useId } from "react";

export function TextInput(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max?: string;
  min?: string;
  required?: boolean;
  step?: string;
  type?: string;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <label htmlFor={id}>{props.label}</label>
      <input
        id={id}
        className="bg-foreground/3 hover:bg-foreground/6 min-w-0 rounded p-2 motion-safe:transition-colors"
        max={props.max}
        min={props.min}
        required={props.required ?? true}
        step={props.step ?? "0.1"}
        type={props.type ?? "text"}
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </div>
  );
}

export function SelectInput<const T extends string>(props: {
  label: string;
  value: T;
  options: readonly T[];
  labels: Record<T, string>;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <label htmlFor={id}>{props.label}</label>
      <select
        id={id}
        value={props.value}
        className="bg-foreground/3 hover:bg-foreground/6 min-w-0 rounded p-2 motion-safe:transition-colors"
        onChange={(event) => {
          const value = props.options.find((option) => option === event.target.value);
          if (value !== undefined) props.onChange(value);
        }}
      >
        {props.options.map((option) => (
          <option key={option} value={option} className="bg-background text-foreground">
            {props.labels[option]}
          </option>
        ))}
      </select>
    </div>
  );
}
