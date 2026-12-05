import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import PriceToggle from './PriceToggle';

jest.mock('react-native-css-interop/jsx-runtime', () => jest.requireActual('react/jsx-runtime'));

describe('PriceToggle', () => {
  let tree: ReactTestRenderer;
  const onToggle = jest.fn();

  afterEach(() => {
    act(() => tree.unmount());
    jest.clearAllMocks();
  });

  function render(isAnnual: boolean) {
    act(() => {
      tree = create(<PriceToggle isAnnual={isAnnual} onToggle={onToggle} />);
    });
  }

  it('renders the monthly state and requests annual pricing when toggled', () => {
    render(false);

    const toggle = tree.root.findByProps({ role: 'switch' });
    const monthlyLabel = tree.root.findByProps({ children: 'Monthly' });
    const annualLabel = tree.root.findByProps({ children: 'Annual' });
    const thumb = toggle.findByType('span');

    expect(toggle.props['aria-checked']).toBe(false);
    expect(toggle.props.className).toContain('bg-gray-200 dark:bg-gray-700');
    expect(monthlyLabel.props.className).toContain('text-foreground');
    expect(annualLabel.props.className).toContain('text-muted-foreground');
    expect(thumb.props.className).toContain('translate-x-1');
    expect(tree.root.findByProps({ children: 'Save 20%' })).toBeTruthy();

    act(() => toggle.props.onClick());
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it('renders the annual state and requests monthly pricing when toggled', () => {
    render(true);

    const toggle = tree.root.findByProps({ role: 'switch' });
    const monthlyLabel = tree.root.findByProps({ children: 'Monthly' });
    const annualLabel = tree.root.findByProps({ children: 'Annual' });
    const thumb = toggle.findByType('span');

    expect(toggle.props['aria-checked']).toBe(true);
    expect(toggle.props.className).toContain('bg-brand');
    expect(monthlyLabel.props.className).toContain('text-muted-foreground');
    expect(annualLabel.props.className).toContain('text-foreground');
    expect(thumb.props.className).toContain('translate-x-6');

    act(() => toggle.props.onClick());
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith(false);
  });
});
