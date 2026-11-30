/* ============================================================
   Panel · Ajustes (nombre, jornada y contraseña)
   ============================================================ */
import { $, enviar, avisar, sesion, pintarUsuario, mostrarError, ocultarError, conBoton } from './comun.js';

const formPerfil = $('form-perfil');
const formClave = $('form-clave');
let iniciado = false;

async function guardarPerfil(evento) {
  evento.preventDefault();
  const error = formPerfil.querySelector('[data-error]');
  ocultarError(error);
  const datos = {
    nombre: formPerfil.nombre.value.trim(),
    horaEntrada: formPerfil.horaEntrada.value,
    horaSalida: formPerfil.horaSalida.value
  };
  if (datos.nombre.length < 2) return mostrarError(error, 'Escribí tu nombre.', formPerfil.nombre);
  if (!datos.horaEntrada || !datos.horaSalida || datos.horaSalida <= datos.horaEntrada) {
    return mostrarError(error, 'La salida tiene que ser después de la entrada.', formPerfil.horaSalida);
  }

  await conBoton(formPerfil.querySelector('[type="submit"]'), async () => {
    try {
      sesion.usuario = await enviar('/api/auth/perfil', 'PUT', datos);
      pintarUsuario();
      avisar('Jornada guardada');
    } catch (e) {
      mostrarError(error, e.message);
    }
  });
}

async function cambiarClave(evento) {
  evento.preventDefault();
  const error = formClave.querySelector('[data-error]');
  ocultarError(error);
  const datos = { actual: formClave.actual.value, nueva: formClave.nueva.value };
  if (!datos.actual) return mostrarError(error, 'Escribí tu contraseña actual.', formClave.actual);
  if (datos.nueva.length < 8) return mostrarError(error, 'La nueva debe tener al menos 8 caracteres.', formClave.nueva);

  await conBoton(formClave.querySelector('[type="submit"]'), async () => {
    try {
      await enviar('/api/auth/clave', 'PUT', datos);
      formClave.reset();
      avisar('Contraseña cambiada. Se cerraron las otras sesiones.');
    } catch (e) {
      mostrarError(error, e.message);
    }
  });
}

export function iniciar() {
  if (iniciado) return;
  iniciado = true;
  formPerfil.addEventListener('submit', guardarPerfil);
  formClave.addEventListener('submit', cambiarClave);
}

export function mostrar() {
  const u = sesion.usuario;
  formPerfil.nombre.value = u.nombre;
  formPerfil.horaEntrada.value = u.horaEntrada;
  formPerfil.horaSalida.value = u.horaSalida;
  $('clave-email').textContent = `Entrás con ${u.email}.`;
  ocultarError(formPerfil.querySelector('[data-error]'));
  ocultarError(formClave.querySelector('[data-error]'));
}
