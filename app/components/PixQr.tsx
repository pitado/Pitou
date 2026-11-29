/** Exibe exclusivamente a imagem original retornada pelo Mercado Pago. */
export default function PixQr({ original }: { original: string | null }) {
  if (!original) return null;
  return <div className="pt-pix-qr">
    <div className="pt-pix-qr-frame">
      <img width={256} height={256} src={"data:image/png;base64," + original} alt="QR Code Pix do Mercado Pago" />
    </div>
  </div>;
}
