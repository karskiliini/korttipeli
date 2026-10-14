import type { ConfigProperty, ConfigSchema } from '@korttipeli/engine';
import { coerceValue } from '../game/config.ts';
import type { ConfigValues } from '../game/config.ts';

/** Sääntöeditori, joka rakennetaan VariantConfig-skeemasta (boolean -> valintaruutu, enum -> valikko, integer -> numero). */
export function RuleEditor(props: { schema: ConfigSchema; values: ConfigValues; onChange: (v: ConfigValues) => void }) {
  const { schema, values, onChange } = props;
  const set = (key: string, prop: ConfigProperty, raw: string | boolean): void =>
    onChange({ ...values, [key]: coerceValue(prop, raw) });
  return (
    <div className="rule-editor">
      {Object.entries(schema.properties).filter(([, prop]) => !prop.hidden).map(([key, prop]) => {
        const value = values[key] ?? prop.default;
        const id = `rule-${key}`;
        return (
          <div className="rule-row" key={key} title={prop.description}>
            <label htmlFor={id}>{prop.title}</label>
            {prop.type === 'boolean' ? (
              <input id={id} type="checkbox" checked={value === true} disabled={prop.readOnly} onChange={(e) => set(key, prop, e.target.checked)} />
            ) : prop.enum ? (
              <select id={id} value={String(value)} disabled={prop.readOnly} onChange={(e) => set(key, prop, e.target.value)}>
                {prop.enum.map((opt, i) => (
                  <option key={String(opt)} value={String(opt)}>
                    {prop.enumTitles?.[i] ?? String(opt)}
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
            {prop.description && <small className="muted">{prop.description}</small>}
          </div>
        );
      })}
    </div>
  );
}
