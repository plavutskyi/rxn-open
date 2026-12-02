import dynamic from 'next/dynamic';

/**
 * Alerts on an event's chance on the terminal: where the build has the Predictions tab, an alert set on an
 * event is said while RXN is open, on whichever page of the terminal — once the deployment's own switch says so
 * (`RXN_PREDICT_EVENT`, asked only while an alert is set). Anything else — and no code of it is loaded.
 */
export const EventAlertsDoor =
  process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'read' || process.env.NEXT_PUBLIC_RXN_PREDICTIONS === 'trade' ? dynamic(() => import('./EventAlertsWatch').then((m) => m.EventAlertsWatch), { ssr: false }) : null;
