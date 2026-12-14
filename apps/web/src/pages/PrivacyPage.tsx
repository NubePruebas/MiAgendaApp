import { Link } from "react-router";

const CONTACT_EMAIL = "soporte.web.jvela@gmail.com";

export function PrivacyPage() {
  return (
    <main className="min-h-dvh bg-hero px-6 py-12">
      <div className="mx-auto w-full max-w-3xl">
        <Link to="/" className="text-sm font-semibold text-stone-500 hover:text-stone-800">
          ← Volver al inicio
        </Link>

        <div className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xl shadow-brand-900/5 sm:p-10">
          <p className="text-sm font-semibold uppercase tracking-widest text-brand-700">Legal</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Aviso de privacidad</h1>
          <p className="mt-2 text-sm text-stone-500">Última actualización: diciembre de 2026.</p>

          <div className="mt-8 space-y-6 text-sm leading-relaxed text-stone-700">
            <section>
              <h2 className="text-base font-semibold text-stone-900">Responsable</h2>
              <p className="mt-2">
                MiAgendaApp es una aplicación para administrar citas de negocios de belleza. El
                responsable del tratamiento de los datos es el titular de esta instalación. Para
                cualquier asunto relacionado con privacidad puedes escribir a{" "}
                <a className="font-semibold text-brand-700 hover:underline" href={`mailto:${CONTACT_EMAIL}`}>
                  {CONTACT_EMAIL}
                </a>
                .
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-stone-900">Qué datos se guardan</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>Datos de la cuenta: nombre, correo, contraseña cifrada y teléfono opcional.</li>
                <li>Datos del negocio: nombre, dirección, contacto, horarios, servicios y equipo.</li>
                <li>Datos de clientes del negocio: nombre, teléfono, correo y citas.</li>
                <li>Fotos y logos que el negocio sube voluntariamente.</li>
                <li>Registros técnicos mínimos para seguridad y funcionamiento.</li>
              </ul>
            </section>

            <section>
              <h2 className="text-base font-semibold text-stone-900">Para qué se usan</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>Crear y administrar la agenda, las citas y los recordatorios.</li>
                <li>Permitir que los clientes reserven y consulten su cita.</li>
                <li>Enviar correos de recuperación de contraseña y avisos del servicio.</li>
                <li>Mantener la seguridad, prevenir abuso y corregir fallos.</li>
              </ul>
            </section>

            <section>
              <h2 className="text-base font-semibold text-stone-900">Con quién se comparten</h2>
              <p className="mt-2">
                No se venden ni se rentan datos personales. Solo se comparten con proveedores
                necesarios para operar el servicio (por ejemplo, el servicio de correo) y cuando la
                ley lo exija. Cada negocio es responsable de los datos de sus propios clientes y de
                contar con su consentimiento.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-stone-900">Cuánto tiempo se conservan</h2>
              <p className="mt-2">
                Mientras la cuenta esté activa y el tiempo necesario para cumplir obligaciones
                legales. Los respaldos se conservan por periodos limitados y se eliminan de forma
                segura. Al cerrar una cuenta puedes solicitar la eliminación de sus datos.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-stone-900">Tus derechos</h2>
              <p className="mt-2">
                Puedes pedir acceso, corrección, eliminación u oposición al tratamiento de tus
                datos, así como retirar tu consentimiento, escribiendo a{" "}
                <a className="font-semibold text-brand-700 hover:underline" href={`mailto:${CONTACT_EMAIL}`}>
                  {CONTACT_EMAIL}
                </a>
                . Responderemos en un plazo razonable y podremos pedirte que acredites tu identidad.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-stone-900">Seguridad</h2>
              <p className="mt-2">
                Las contraseñas se guardan cifradas, las sesiones usan cookies seguras y el acceso a
                los datos está separado por negocio. Aun así, ningún sistema es infalible: si
                detectas un problema, repórtalo al correo de contacto.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-stone-900">Cambios a este aviso</h2>
              <p className="mt-2">
                Si cambiamos este aviso, publicaremos la nueva versión en esta misma página con su
                fecha de actualización.
              </p>
            </section>
          </div>

          <p className="mt-10 text-sm text-stone-500">
            <Link to="/login" className="font-semibold text-brand-700 hover:underline">
              Volver a entrar
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
