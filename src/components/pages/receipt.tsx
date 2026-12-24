import { ReceiptMount } from "@/components/shell/receipt-mount";
import { ZoneBoundary } from "@/components/shell/zone-boundary";

/**
 * The page a shared verification receipt is read on. The code arrives in the
 * address and the receipt from the server, so everything on it is drawn in the
 * browser; the page itself is a shell that is the same for every receipt.
 */
export function ReceiptPage() {
  return (
    <ZoneBoundary zone="receipt">
      <ReceiptMount />
    </ZoneBoundary>
  );
}
