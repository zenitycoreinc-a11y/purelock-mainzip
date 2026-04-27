import { requireNativeView } from 'expo';
import * as React from 'react';

import { PureLockEnforcementViewProps } from './PureLockEnforcement.types';

const NativeView: React.ComponentType<PureLockEnforcementViewProps> =
  requireNativeView('PureLockEnforcement');

export default function PureLockEnforcementView(props: PureLockEnforcementViewProps) {
  return <NativeView {...props} />;
}
