// Número público de atendimento (formato internacional, apenas dígitos).
const commercialWhatsApp: string = "5544998603509";

export default function WhatsAppContact({ demo = false }: { demo?: boolean }) {
  if (!/^[1-9]\d{7,14}$/.test(commercialWhatsApp)) return null;
  const message = encodeURIComponent("Olá! Gostaria de saber mais sobre o Pitou.");
  return (
    <a className="pitou-whatsapp-contact" data-demo={demo ? "true" : undefined} href={`https://wa.me/${commercialWhatsApp}?text=${message}`}
      target="_blank" rel="noopener noreferrer" aria-label="Falar com o Pitou pelo WhatsApp" title="Fale com o Pitou">
      <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.198.297-.767.966-.94 1.164-.173.199-.347.224-.644.075-.297-.149-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.447-.52.149-.173.198-.297.297-.496.1-.198.05-.372-.025-.52-.074-.15-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479s1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.262.489 1.693.625.712.227 1.36.195 1.871.118.57-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.032-1.378l-.361-.214-3.741.981.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.256c.001-5.452 4.436-9.886 9.89-9.886a9.82 9.82 0 0 1 6.994 2.9 9.82 9.82 0 0 1 2.893 7c-.002 5.452-4.437 9.886-9.892 9.886m8.413-18.297A11.82 11.82 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.87 11.87 0 0 0 5.684 1.447h.005c6.554 0 11.89-5.335 11.892-11.893a11.82 11.82 0 0 0-3.48-8.413Z"/>
      </svg>
    </a>
  );
}
