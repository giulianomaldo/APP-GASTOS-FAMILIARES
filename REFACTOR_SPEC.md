1. Modelo de Datos

// --- CONFIGURACIÓN DEL HOGAR ---
interface ConfiguracionHogar {
  id: string;
  onboardingCompletado: boolean;
  moneda: string; // Código ISO 4217 de tres letras
  // Qué pasa con un invitado si al cargar el gasto no se indica quién lo absorbe
  reglaInvitadoPorDefecto: 'DIVIDIR_ENTRE_PRESENTES' | 'ABSORBE_RESPONSABLE_FIJO';
  responsableInvitadosPorDefectoId: string | null; // FK -> Integrante
}

interface Integrante {
  id: string;
  nombre: string;
  esPermanente: boolean;
  // Si no es null, otro integrante permanente absorbe sus gastos compartidos
  absorbidoPorId: string | null; // FK -> Integrante
  activo: boolean; // Baja lógica: nunca borrar físicamente para no romper historial
}

// Reglas preconfiguradas para invitados frecuentes (ej: "Pareja de Ana" -> absorbe Ana)
interface ReglaInvitado {
  id: string;
  etiqueta: string; // ej: "Invitado de Juan", "Novia de Lucas"
  absorbidoPorId: string; // FK -> Integrante (quién paga su parte)
}

type TipoCategoriaBase = 'COMPRAS' | 'SERVICIOS' | 'PRESTAMO_INFORMAL';

interface Categoria {
  id: string;
  nombre: string; // ej: "Supermercado", "Picada/Snacks", "Luz", "Préstamo personal"
  tipoBase: TipoCategoriaBase;
  activa: boolean;
}

// --- MOVIMIENTOS Y LIBRO MAYOR (INMUTABLES) ---
interface Gasto {
  id: string;
  fecha: string; // ISO "YYYY-MM-DD"
  descripcion: string;
  montoTotalCentavos: number; // Entero en centavos para evitar errores de punto flotante
  categoriaId: string;
  tipoBase: TipoCategoriaBase;
  pagadoPorId: string; // FK -> Integrante (elegido libremente en el selector)
  creadoEn: string;
}

// Snapshot exacto de quién generó deuda con quién en el momento del gasto
interface Obligacion {
  id: string;
  gastoId: string;
  fecha: string; // Misma fecha del gasto (clave para el cálculo "desde cuándo")
  deudorId: string; // Quién debe (ya aplicada la absorción)
  acreedorId: string; // Quien pagó el gasto
  montoCentavos: number;
  origenDetalle: string; // ej: "Parte propia + absorbido: Hijo (2/4)"
}

// Pagos totales o parciales para saldar cuentas
interface Pago {
  id: string;
  fecha: string; // ISO "YYYY-MM-DD"
  deudorId: string; // Quien entrega el dinero
  acreedorId: string; // Quien recibe el dinero
  montoCentavos: number;
  nota?: string;
}

2. Lógica de Absorción al Registrar un Gasto
Cuando alguien carga un gasto, el motor genera las filas de Obligacion según el tipo de categoría:

A. Compras del hogar y Servicios (COMPRAS / SERVICIOS)
Armar la lista de participantes reales del gasto:

Integrantes permanentes seleccionados (por defecto todos en SERVICIOS, seleccionables en COMPRAS).

Invitados agregados en ese gasto (cada invitado lleva su absorbidoPorId según la regla elegida o el valor por defecto).

Dividir en centavos exactos:

cuotaBase = Math.floor(montoTotalCentavos / totalParticipantes)

resto = montoTotalCentavos % totalParticipantes (se reparte de a 1 centavo entre los primeros participantes o se asigna al pagador para que la suma cierre al centavo exacto).

Resolver el responsable final (absorción):

Si un participante tiene absorbidoPorId, su cuota se redirige a ese responsable.

Usar una función resolverResponsable(id) que siga la cadena por si A absorbe a B y B absorbe a C, con un Set de visitados para impedir bucles infinitos (y validar en el onboarding que nadie pueda absorberse a sí mismo ni crear ciclos).

Agrupar y crear obligaciones:

Sumar todas las cuotas que cayeron bajo el mismo responsableId.

Descartar al pagadoPorId (nadie se debe dinero a sí mismo).

Por cada otro responsableId con monto mayor a 0, insertar una Obligacion hacia pagadoPorId.

B. Gastos informales / Préstamos (PRESTAMO_INFORMAL)
Excepción clave: acá la absorción permanente se ignora por defecto. Si la madre absorbe la comida de la hija, pero le presta plata para una remera, la deuda es directa hija → madre por el 100% del monto (con un checkbox opcional "Aplicar absorción" por si en algún caso puntual quieren que lo absorba otro).

Se inserta una única Obligacion directa: deudorId = beneficiario, acreedorId = pagadoPorId, montoCentavos = montoTotalCentavos.

3. Cálculo de Saldos y "Desde cuándo" (con Pagos Parciales)
Para saber cuánto se deben dos personas A y B (y desde qué fecha exacta), se evalúa el par de forma bilateral usando criterio FIFO (lo más viejo se salda primero).

Paso 1: Saldo neto del par {A, B}
cargosA_hacia_B: suma de Obligacion (A debe a B) + Pago (B le dio plata de más a A).

creditosA_hacia_B: suma de Obligacion (B debe a A) + Pago (A le pagó a B).

saldoNeto = cargosA_hacia_B - creditosA_hacia_B

Si saldoNeto es 0, están a mano. Si es positivo, A le debe a B; si es negativo, B le debe a A (invertís los roles y corrés el Paso 2).

Paso2: Fecha "desde cuándo" en 10 líneas (truco de acumulación inversa)

interface MovimientoCargo {
  fecha: string; // "YYYY-MM-DD"
  montoCentavos: number;
}

function calcularDesdeCuando(
  cargosDelDeudorAlAcreedor: MovimientoCargo[],
  saldoNetoCentavos: number
): string | null {
  if (saldoNetoCentavos <= 0) return null;

  // Ordenar del más reciente al más antiguo
  const ordenados = [...cargosDelDeudorAlAcreedor].sort((a, b) =>
    b.fecha.localeCompare(a.fecha)
  );

  let acumulado = 0;
  for (const mov of ordenados) {
    acumulado += mov.montoCentavos;
    if (acumulado >= saldoNetoCentavos) {
      return mov.fecha; // Fecha del cargo impago más antiguo
    }
  }

  return ordenados[ordenados.length - 1]?.fecha ?? null;
}

4. Validaciones obligatorias 

Sin ciclos de absorción: al guardar el onboarding o ajustes, rechazar si A → B y B → A (o cadenas circulares).

Baja lógica de integrantes: si alguien se muda de la casa, marcar activo = false para que no aparezca en gastos nuevos, pero siga visible en el historial y en deudas pendientes hasta que su saldo llegue a 0.

Edición/eliminación de gastos: al editar un gasto existente, borrar sus filas en Obligacion y regenerarlas con los datos nuevos (respetando la fecha original).

Sin decimales en el motor: guardar y operar todo en centavos enteros y dividir por 100 únicamente al formatear en la interfaz.

