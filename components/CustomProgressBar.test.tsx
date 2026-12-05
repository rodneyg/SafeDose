import { render, screen } from '@testing-library/react-native';
import { View } from 'react-native';
import CustomProgressBar from './CustomProgressBar';

describe('CustomProgressBar', () => {
  it.each([
    { currentStep: 0, totalSteps: 4, expectedWidth: '0%' },
    { currentStep: 2, totalSteps: 4, expectedWidth: '50%' },
    { currentStep: 4, totalSteps: 4, expectedWidth: '100%' },
  ])(
    'renders step $currentStep of $totalSteps at $expectedWidth',
    ({ currentStep, totalSteps, expectedWidth }) => {
      const { UNSAFE_getAllByType } = render(
        <CustomProgressBar currentStep={currentStep} totalSteps={totalSteps} />,
      );

      expect(screen.getByText(`Step ${currentStep} of ${totalSteps}`)).toBeTruthy();
      expect(UNSAFE_getAllByType(View)[2].props.style).toEqual([
        expect.objectContaining({ height: '100%' }),
        { width: expectedWidth },
      ]);
    },
  );

  it('updates the label and fill width when progress changes', () => {
    const { rerender, UNSAFE_getAllByType } = render(
      <CustomProgressBar currentStep={1} totalSteps={5} />,
    );

    rerender(<CustomProgressBar currentStep={3} totalSteps={5} />);

    expect(screen.queryByText('Step 1 of 5')).toBeNull();
    expect(screen.getByText('Step 3 of 5')).toBeTruthy();
    expect(UNSAFE_getAllByType(View)[2].props.style).toEqual([
      expect.objectContaining({ height: '100%' }),
      { width: '60%' },
    ]);
  });
});
