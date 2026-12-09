import { Resend } from "resend";
import { validarSolicitudSoporte } from "@/lib/utils/soporte";
import { escaparHtml } from "@/lib/utils/validacion";


export async function POST(req: Request) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  try {
    const body = await req.json();

    // Se valida de nuevo aquí: la ruta es pública y se puede llamar sin el formulario.
    const invalido = validarSolicitudSoporte(body ?? {});
    if (invalido) {
      return Response.json({ success: false, error: invalido }, { status: 400 });
    }

    // Todo lo que escribió la persona va escapado: el cuerpo del correo es HTML.
    const [name, lastName, id, email, type, message] = [
      body.name, body.lastName, body.id, body.email, body.type, body.message,
    ].map((v: string) => escaparHtml(v.trim()));

    const data = await resend.emails.send({
      from: "Soporte EyeSchool <onboarding@resend.dev>",
      to: ["sierrasamuel147@gmail.com"],
      subject: `Nuevo soporte - ${type}`,
      html: `
        <h2>Nuevo mensaje de soporte</h2>

        <p><strong>Nombre:</strong> ${name} ${lastName}</p>
        <p><strong>Cédula:</strong> ${id}</p>
        <p><strong>Correo:</strong> ${email}</p>
        <p><strong>Tipo de ayuda:</strong> ${type}</p>

        <hr/>

        <p><strong>Mensaje:</strong></p>
        <p style="white-space:pre-wrap">${message}</p>
      `,
    });

    return Response.json({ success: true, data });

  } catch (error) {
    console.error(error);

    return Response.json(
      { success: false, error: "Error enviando el correo" },
      { status: 500 }
    );
  }
}