import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

import { OnboardingProvider, useOnboardingDetails } from './OnboardingContext';

describe('OnboardingContext', () => {
  it('provides the initial onboarding details and renders its children', () => {
    let observedDetails: ReturnType<typeof useOnboardingDetails>['details'] | undefined;

    function Consumer() {
      observedDetails = useOnboardingDetails().details;
      return <span>onboarding child</span>;
    }

    const renderer = create(
      <OnboardingProvider>
        <Consumer />
      </OnboardingProvider>,
    );

    expect(observedDetails).toEqual({
      age: null,
      birthDate: null,
      limitedFunctionality: false,
    });
    expect(renderer.root.findByType('span').children).toEqual(['onboarding child']);
  });

  it('lets consumers replace the onboarding details', () => {
    let context: ReturnType<typeof useOnboardingDetails> | undefined;
    let renderer: ReactTestRenderer;

    function Consumer() {
      context = useOnboardingDetails();
      return null;
    }

    act(() => {
      renderer = create(
        <OnboardingProvider>
          <Consumer />
        </OnboardingProvider>,
      );
    });

    act(() => {
      context!.setDetails({
        age: 17,
        birthDate: '2009-03-14',
        limitedFunctionality: true,
      });
    });

    expect(context!.details).toEqual({
      age: 17,
      birthDate: '2009-03-14',
      limitedFunctionality: true,
    });

    act(() => renderer!.unmount());
  });

  it('throws a clear error when the hook is used without a provider', () => {
    function Consumer() {
      useOnboardingDetails();
      return null;
    }

    expect(() => create(<Consumer />)).toThrow('OnboardingProvider is required');
  });
});
