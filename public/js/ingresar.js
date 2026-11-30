/* ============================================================
   Pantalla de ingreso
   - Si ya hay sesión, va directo al panel.
   - Si la barbería no tiene ninguna cuenta, muestra el alta del dueño.
   ============================================================ */

const $ = (id) => document.getElementById(id);
const formIngresar = $('form-ingresar');
const formConfigurar = $('form-configurar');

function mostrar(id) {
  for (const otro of ['cargando', 'form-ingresar', 'form-configurar', 'sin-conexion']) {
    $(otro).classList.toggle('hidden', otro !== id);
  }
}

async function comprobar() {
  mostrar('cargando');
  try {
    const respuesta = await fetch('/api/auth/estado');
    if (!respuesta.ok) throw new Error();
    const estado = await respuesta.json();
    if (estado.usuario) return window.location.replace('/panel.html');
    mostrar(estado.configurado ? 'form-ingresar' : 'form-configurar');
    (estado.configurado ? formIngresar.email : formConfigurar.nombre).focus();
  } catch {
    mostrar('sin-conexion');
  }
}

function manejar(form, ruta, leer) {
  const error = form.querySelector('[data-error]');
  const boton = form.querySelector('[type="submit"]');

  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    error.classList.add('hidden');
    boton.disabled = true;
    try {
      const respuesta = await fetch(ruta, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(leer())
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) throw new Error(datos.error || 'No se pudo ingresar.');
      window.location.replace('/panel.html');
    } catch (e) {
      error.textContent = e.message;
      error.classList.remove('hidden');
      boton.disabled = false;
    }
  });
}

manejar(formIngresar, '/api/auth/ingresar', () => ({
  email: formIngresar.email.value.trim(),
  clave: formIngresar.clave.value
}));

manejar(formConfigurar, '/api/auth/configurar', () => ({
  nombre: formConfigurar.nombre.value.trim(),
  email: formConfigurar.email.value.trim(),
  clave: formConfigurar.clave.value
}));

$('btn-reintentar').addEventListener('click', comprobar);
comprobar();
