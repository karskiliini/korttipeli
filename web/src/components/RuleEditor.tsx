import { enumTitle, propDescription, propTitle } from '@korttipeli/engine';
import type { ConfigProperty, ConfigSchema } from '@korttipeli/engine';
import { useI18n } from '../i18n/react.ts';
import { coerceValue } from '../game/config.ts';
import type { ConfigValues } from '../game/config.ts';

/** Sääntöeditori, joka rakennetaan VariantConfig-skeemasta (boolean -> valintaruutu, enum -> valikko, integer -> numero). */
export function RuleEditor(props: { schema: ConfigSchema; values: ConfigValues; onChange: (v: ConfigValues) => void }) {
  const { schema, values, onChange } = props;
  const { locale } = useI18n();
  const set = (key: string, prop: ConfigProperty, raw: string | boolean): void =>
    onChange({ ...values, [key]: coerceValue(prop, raw) });
  return (
    <div className="rule-editor">
      {Object.entries(schema.properties).filter(([, prop]) => !prop.hidden).map(([key, prop]) => {
        const value = values[key] ?? prop.default;
        const id = `rule-${key}`;
        return (
          <div className="rule-row" key={key} title={propDescription(prop, locale)}>
            <label htmlFor={id}>{propTitle(prop, locale)}</label>
            {prop.type === 'boolean' ? (
              <input id={id} type="checkbox" checked={value === true} disabled={prop.readOnly} onChange={(e) => set(key, prop, e.target.checked)} />
            ) : prop.enum ? (
              <select id={id} value={String(value)} disabled={prop.readOnly} onChange={(e) => set(key, prop, e.target.value)}>
                {prop.enum.map((opt, i) => (
                  <option key={String(opt)} value={String(opt)}>
                    {enumTitle(prop, i, locale) ?? String(opt)}
                  </option>
                ))}
              </select>
            ) : prop.type === 'integer' ? (
              <input
                id={id}
                type="number"
                value={Number(value)}
                min={prop.minimum}
                max={prop.maximum}
                disabled={prop.readOnly}
                onChange={(e) => e.target.value !== '' && set(key, prop, e.target.value)}
              />
            ) : (
              <input id={id} type="text" value={String(value)} disabled={prop.readOnly} onChange={(e) => set(key, prop, e.target.value)} />
            )}
            {prop.description && <small className="muted">{propDescription(prop, locale)}</small>}
          </div>
        );
      })}
    </div>
  );
}
