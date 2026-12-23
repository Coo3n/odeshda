import { QRCodeSVG } from 'qrcode.react';
import { Button } from '../components/core/Button';
import { Sheet } from '../components/overlay/Sheet';
import { GITHUB_REPO_URL } from '../config';

// The address as a person would type it: without "https://" at the start.
const TYPED_ADDRESS = GITHUB_REPO_URL.replace(/^https?:\/\//, '');

interface QrCodeSheetProps {
  onClose: () => void;
}

/**
 * Popup with a big QR code of the project's GitHub repository. Somebody who sees the mirror on this screen can
 * scan the code, open the repository, and run Supergeil on their own computer. The QR code button in the corner
 * of the mirror opens it (Studio.tsx).
 *
 * The code points at the repository on purpose, and not at the website: a public address of the website is a
 * tunnel to one developer's computer (docs/cloudflare-tunnel.md), and that address is not for everybody.
 *
 * The qrcode.react library draws the code from the text of GITHUB_REPO_URL every time the popup opens. So there
 * is no picture file of the code, and a new address needs no new picture.
 */
export function QrCodeSheet({ onClose }: QrCodeSheetProps) {
  return (
    <Sheet
      // The text says what the visitor gets after the scan. It does not explain how to scan: people know that.
      title="Run it yourself"
      description="The code opens on GitHub. The README shows how to run it on your computer."
      onClose={onClose}
      footer={<Button size="lg" block onClick={onClose}>Done</Button>}
    >
      <div className="kit-qr">
        {/* Keep the library's colours, black on white, although the popup is black: many phones do not read a
            light code on a dark background.
            level "M": the phone can still read the code when about 15% of it is hidden or blurred.
            marginSize 4: the white border that the QR standard asks for, 4 of the code's small squares wide.
            The size comes from product.css (.kit-qr__code). */}
        <QRCodeSVG className="kit-qr__code" value={GITHUB_REPO_URL} level="M" marginSize={4} title={'QR code for ' + TYPED_ADDRESS} />
        {/* For people who cannot scan the code. */}
        <p className="kit-qr__address">{TYPED_ADDRESS}</p>
      </div>
    </Sheet>
  );
}
