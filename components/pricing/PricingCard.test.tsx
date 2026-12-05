import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import PricingCard, { PricingPlan } from './PricingCard';

jest.mock('lucide-react', () => ({ Check: 'Check', X: 'X' }));
jest.mock('@/components/ui/button', () => ({
  Button: ({ children, ...props }: React.PropsWithChildren<Record<string, unknown>>) => (
    <button {...props}>{children}</button>
  ),
}));

const basePlan: PricingPlan = {
  name: 'Starter',
  price: { monthly: 12, annual: 120 },
  description: 'Core dosing tools',
  features: [
    { name: 'Dose calculator', available: true },
    { name: 'Priority support', available: false },
  ],
  cta: 'Choose Starter',
  priceId: { monthly: 'monthly-price', annual: 'annual-price' },
};

function render(plan: PricingPlan = basePlan, isAnnual = false, onSelectPlan = jest.fn()) {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<PricingCard plan={plan} isAnnual={isAnnual} onSelectPlan={onSelectPlan} />);
  });
  return tree;
}

function text(tree: ReactTestRenderer) {
  return tree.root.findAllByType('span').map(node => node.children.join(''));
}

describe('PricingCard', () => {
  it.each([
    [false, '$12', '/month'],
    [true, '$120', '/year'],
  ])('shows the selected billing period when annual is %s', (isAnnual, price, period) => {
    const tree = render(basePlan, isAnnual);

    expect(text(tree)).toEqual(expect.arrayContaining([price, period]));
  });

  it.each([
    ['popular', 'Most Popular', 'pricing-card-popular', 'popular-badge'],
    ['best-value', 'Best Value', 'pricing-card-best-value', 'value-badge'],
  ] as const)('renders the %s badge and highlighted button', (badge, label, cardClass, badgeClass) => {
    const tree = render({ ...basePlan, badge });
    const card = tree.root.findAllByType('div')[0];
    const badgeNode = tree.root.findAllByType('div').find(node => node.props.className?.includes(badgeClass));
    const button = tree.root.findByType('button');

    expect(card.props.className).toContain(cardClass);
    expect(badgeNode?.children).toContain(label);
    expect(button.props.variant).toBe('default');
    expect(button.props.className).toContain('bg-brand');
  });

  it('shows demand pricing details only for a positive increase', () => {
    const dynamicPlan = {
      ...basePlan,
      dynamicPrice: { basePrice: 10, currentPrice: 12, percentIncrease: 20 },
    };
    const tree = render(dynamicPlan);

    expect(text(tree)).toContain('$10');
    expect(tree.root.findAllByType('div').some(node => node.children.includes('In demand'))).toBe(true);
    expect(tree.root.findAllByType('div').some(node =>
      node.children.join('').includes('increased pricing by 20%'),
    )).toBe(true);

    expect(text(render({
      ...dynamicPlan,
      dynamicPrice: { ...dynamicPlan.dynamicPrice, percentIncrease: 0 },
    }))).not.toContain('$10');
  });

  it.each([
    [{ trialDays: 14 }, 'Free 14-day trial'],
    [{ isTrial: true }, 'Free 7-day trial'],
  ])('renders the applicable trial copy', (trial, expected) => {
    expect(text(render({ ...basePlan, ...trial }))).toContain(expected);
  });

  it('marks feature availability and passes the plan to the selection callback', () => {
    const onSelectPlan = jest.fn();
    const tree = render(basePlan, false, onSelectPlan);
    const availableFeature = tree.root.findAllByType('span').find(node => node.children.includes('Dose calculator'))!;
    const unavailableFeature = tree.root.findAllByType('span').find(node => node.children.includes('Priority support'))!;
    const button = tree.root.findByType('button');

    expect(tree.root.findAllByType('Check')).toHaveLength(1);
    expect(tree.root.findAllByType('X')).toHaveLength(1);
    expect(availableFeature.props.className).toBe('text-foreground');
    expect(unavailableFeature.props.className).toBe('text-muted-foreground');
    expect(button.props.variant).toBe('outline');

    act(() => button.props.onClick());
    expect(onSelectPlan).toHaveBeenCalledWith(basePlan);
  });
});
