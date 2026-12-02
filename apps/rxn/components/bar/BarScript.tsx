import { BAR_SCRIPT } from '@/lib/bar/script';

/**
 * The bar's script on a Next page, once: drawn on the server into the page, named by hash in every page's
 * policy (`lib/csp.ts`). A second one on the same page does nothing (`window.__rxnBar`).
 */
export function BarScript() {
  return <script dangerouslySetInnerHTML={{ __html: BAR_SCRIPT }} />;
}
