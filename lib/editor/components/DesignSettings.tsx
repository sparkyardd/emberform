"use client";

import Select from "../../ui/Select";
import { FONTS, THEMES } from "../../form/defaults";
import type { Theme } from "../../form/types";
import { getPresetLabel, useI18n } from "../../preferences";

type DesignSettingsProps = {
  theme: Theme;
  onChangeTheme: (patch: Partial<Theme>) => void;
};

export default function DesignSettings({
  theme,
  onChangeTheme,
}: DesignSettingsProps) {
  const { t, locale } = useI18n();
  return (
    <>
      <div className="panel">
        <span className="cap">{t("presets")}</span>
        <div className="presets">
          {Object.entries(THEMES).map(([name, preset]) => {
            const active =
              theme.bg.toLowerCase() === preset.bg &&
              theme.card.toLowerCase() === preset.card &&
              theme.ink.toLowerCase() === preset.ink &&
              theme.accent.toLowerCase() === preset.accent;

            return (
              <button
                key={name}
                type="button"
                className="preset-chip"
                aria-pressed={active}
                style={{
                  background: preset.bg,
                  color: preset.ink,
                  borderColor: preset.accent,
                }}
                onClick={() =>
                  onChangeTheme({
                    ...preset,
                    font: theme.font,
                    radius: theme.radius,
                    step: theme.step,
                  })
                }
              >
                <span
                  className="preset-preview"
                  aria-hidden="true"
                  style={{
                    borderColor: `color-mix(in srgb, ${preset.ink} 24%, transparent)`,
                  }}
                >
                  <span
                    className="preset-preview-card"
                    style={{ background: preset.card }}
                  />
                  <span
                    className="preset-preview-accent"
                    style={{ background: preset.accent }}
                  />
                </span>
                <span className="preset-name">{getPresetLabel(name, locale)}</span>
                {active && (
                  <span className="preset-active-mark" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="panel">
        <span className="cap">{t("colors")}</span>
        <div className="colors">
          {(
            [
              ["bg", t("background")],
              ["card", t("cards")],
              ["ink", t("text")],
              ["accent", t("accent")],
            ] as const
          ).map(([key, label]) => (
            <div className="color" key={key}>
              <input
                type="color"
                aria-label={label}
                value={theme[key]}
                onChange={(event) =>
                  onChangeTheme({ [key]: event.target.value.toLowerCase() })
                }
              />
              <span>{label}</span>
              <code>{theme[key]}</code>
            </div>
          ))}
        </div>
      </div>

      <div className="panel">
        <div className="fld">
          <span>{t("font")}</span>
          <Select
            label={t("font")}
            value={theme.font}
            options={FONTS.map((font) => ({ value: font, label: font }))}
            onChange={(font) => onChangeTheme({ font })}
          />
        </div>
        <label className="range">
          <span>
            {t("radius")}<b>{theme.radius}px</b>
          </span>
          <input
            type="range"
            min={0}
            max={32}
            value={theme.radius}
            onChange={(event) =>
              onChangeTheme({ radius: Number(event.target.value) })
            }
          />
        </label>
        <label className="tgl">
          <input
            type="checkbox"
            checked={theme.step}
            onChange={(event) =>
              onChangeTheme({ step: event.target.checked })
            }
          />
          {t("oneQuestion")}
        </label>
      </div>
    </>
  );
}
