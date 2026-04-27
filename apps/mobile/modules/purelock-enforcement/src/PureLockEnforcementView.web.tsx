import * as React from 'react';

import { PureLockEnforcementViewProps } from './PureLockEnforcement.types';

export default function PureLockEnforcementView(props: PureLockEnforcementViewProps) {
  return (
    <div>
      <iframe
        style={{ flex: 1 }}
        src={props.url}
        onLoad={() => props.onLoad({ nativeEvent: { url: props.url } })}
      />
    </div>
  );
}
