import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** A QR code image for `value` (e.g. the room's invite link). */
export default function QrCode({ value, label, size = 132 }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, { margin: 1, width: size * 2, color: { dark: '#1f1452', light: '#ffffff' } })
      .then((url) => !cancelled && setSrc(url))
      .catch(() => !cancelled && setSrc(null));
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  return (
    <div className="qr" style={{ width: size, height: size }}>
      {src && <img src={src} alt={label} width={size} height={size} />}
    </div>
  );
}
