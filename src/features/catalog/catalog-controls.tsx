import type { ReactNode } from "react";
import {
  catalogColumns,
  catalogFields,
  catalogFits,
  catalogRatios,
  CatalogDensity,
  CatalogImageSize,
  CatalogViewType,
  type CatalogPreferences,
} from "@/lib/catalog-preferences";
import type { getCatalogMessages } from "./messages";

type Labels = ReturnType<typeof getCatalogMessages>;

/** Renders a preference control whose values stay within the supplied enum or option list. */
function Choice<T extends string | number>({
  label,
  value,
  options,
  text,
  update,
}: {
  label: string;
  value: T;
  options: readonly T[];
  text: (option: T) => ReactNode;
  update: (option: T) => void;
}) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      <select
        className="control"
        value={value}
        onChange={(event) => {
          const option = options.find((candidate) => String(candidate) === event.target.value);
          if (option !== undefined) update(option);
        }}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {text(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Exposes independent layout, image, density, column and field preferences. */
export function CatalogControls({
  labels,
  preferences,
  update,
}: {
  labels: Labels;
  preferences: CatalogPreferences;
  update: (change: Partial<CatalogPreferences>) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Choice
        label={labels.layout}
        value={preferences.layout}
        options={Object.values(CatalogViewType)}
        text={(value) => labels[value]}
        update={(layout) => update({ layout })}
      />
      <Choice
        label={labels.imageSize}
        value={preferences.imageSize}
        options={Object.values(CatalogImageSize)}
        text={(value) => labels[value]}
        update={(imageSize) => update({ imageSize })}
      />
      <details className="w-full rounded-lg border border-border bg-card p-3 sm:w-auto">
        <summary className="cursor-pointer font-semibold">{labels.preferences}</summary>
        <div className="mt-3 flex flex-wrap gap-3">
          <Choice
            label={labels.imageRatio}
            value={preferences.imageRatio}
            options={catalogRatios}
            text={(value) => labels[value]}
            update={(imageRatio) => update({ imageRatio })}
          />
          <Choice
            label={labels.imageFit}
            value={preferences.imageFit}
            options={catalogFits}
            text={(value) => labels[value]}
            update={(imageFit) => update({ imageFit })}
          />
          <Choice
            label={labels.density}
            value={preferences.density}
            options={Object.values(CatalogDensity)}
            text={(value) => labels[value]}
            update={(density) => update({ density })}
          />
          <Choice
            label={labels.columns}
            value={preferences.columns}
            options={catalogColumns}
            text={String}
            update={(columns) => update({ columns })}
          />
          <fieldset className="flex flex-wrap gap-3">
            <legend className="mb-1 text-sm">{labels.visibleFields}</legend>
            {catalogFields.map((field) => (
              <label className="flex items-center gap-1.5 text-sm" key={field}>
                <input
                  type="checkbox"
                  checked={preferences.fields.includes(field)}
                  onChange={(event) =>
                    update({
                      fields: event.target.checked
                        ? [...preferences.fields, field]
                        : preferences.fields.filter((item) => item !== field),
                    })
                  }
                />
                {labels[field]}
              </label>
            ))}
          </fieldset>
        </div>
      </details>
    </div>
  );
}
