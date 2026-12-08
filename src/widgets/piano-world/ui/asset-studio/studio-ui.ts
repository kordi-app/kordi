export const toggleVariant = (selected: boolean) => selected ? "default" : "outline";

export function optionsFor<Value extends string>(values: readonly Value[], labelFor: (value: Value) => string) {
  return values.map((value) => ({ value, label: labelFor(value) }));
}

export function optionalOptions<Value extends string>(none: string, values: readonly Value[], labelFor: (value: Value) => string) {
  return [{ value: "" as const, label: none }, ...optionsFor(values, labelFor)];
}

export function downloadStudioFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
