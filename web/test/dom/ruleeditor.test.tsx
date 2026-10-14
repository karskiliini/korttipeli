// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ConfigSchema } from '@korttipeli/engine';
import { RuleEditor } from '../../src/components/RuleEditor.tsx';
import './helpers.tsx';

const schema: ConfigSchema = {
  type: 'object',
  properties: {
    hardTwo: { type: 'boolean', title: 'Kova kakkonen', description: 'Kakkonen ei kaada', default: true },
    deal: { type: 'integer', title: 'Korttimäärä', default: 5, minimum: 3, maximum: 7 },
    suit: { type: 'string', title: 'Valtti', default: 'h', enum: ['h', 's'], enumTitles: ['Hertta', 'Pata'] },
    fixed: { type: 'boolean', title: 'Lukittu', default: false, readOnly: true },
    secret: { type: 'boolean', title: 'Piilotettu', default: false, hidden: true },
  },
};

describe('RuleEditor', () => {
  it('renderöi kentät skeemasta oikeilla kontrolleilla', () => {
    render(<RuleEditor schema={schema} values={{}} onChange={() => {}} />);
    expect(screen.getByLabelText('Kova kakkonen')).toBeChecked();
    expect(screen.getByLabelText('Korttimäärä')).toHaveValue(5);
    expect(screen.getByLabelText('Korttimäärä')).toHaveAttribute('max', '7');
    expect(screen.getByLabelText('Valtti')).toHaveValue('h');
    expect(screen.getByRole('option', { name: 'Pata' })).toBeInTheDocument();
    expect(screen.getByLabelText('Lukittu')).toBeDisabled();
    expect(screen.getByText('Kakkonen ei kaada')).toBeInTheDocument();
  });

  it('piilotettua avainta ei renderöidä', () => {
    render(<RuleEditor schema={schema} values={{}} onChange={() => {}} />);
    expect(screen.queryByLabelText('Piilotettu')).toBeNull();
  });

  it('muutokset kutsuvat onChangeä oikeaksi muunnetulla arvolla ja säilyttävät muut', () => {
    const onChange = vi.fn();
    const values = { hardTwo: true, deal: 5, suit: 'h' };
    render(<RuleEditor schema={schema} values={values} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Kova kakkonen'));
    expect(onChange).toHaveBeenLastCalledWith({ ...values, hardTwo: false });
    fireEvent.change(screen.getByLabelText('Korttimäärä'), { target: { value: '6' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...values, deal: 6 });
    fireEvent.change(screen.getByLabelText('Valtti'), { target: { value: 's' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...values, suit: 's' });
  });
});
