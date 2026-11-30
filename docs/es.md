# CP / Metro de Lisboa

Siga el transporte público de Lisboa en Gladys: el estado del servicio de las cuatro líneas del **Metro de Lisboa** y las salidas en tiempo real de los trenes de **CP** (Comboios de Portugal) en las estaciones que elija, con sus retrasos y supresiones.

Sin cuenta ni clave de API: la integración lee el estado público del metro y los paneles de salidas en tiempo real publicados por Infraestruturas de Portugal (IP), el gestor de la red ferroviaria, que incluyen los trenes de CP. Necesita acceso a Internet.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **CP / Metro de Lisboa** y haga clic en **Instalar**.
3. Espere a que el contenedor arranque: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** de la integración:

- **Seguir el Metro de Lisboa**: crea el dispositivo _Metro de Lisboa_ (activado por defecto).
- **Estaciones de CP**: las estaciones que seguir, separadas por comas (5 como máximo), por su nombre (`Lisboa-Oriente, Sintra`) o su id de 7 cifras (`9431039`). ¿Duda con la ortografía? El botón **Buscar una estación de CP** lista las estaciones que coinciden con su id.
- **Ventana de salidas**: hasta dónde miran los paneles (120 minutos por defecto).
- **Alerta de retraso desde**: un tren con al menos estos minutos de retraso dispara el desencadenante _Tren con retraso_ (5 minutos por defecto).
- **Intervalo de actualización**: frecuencia de lectura de los datos, en segundos (120 por defecto, 60 como mínimo).

Guarde y use **Probar la conexión**: indica, para el metro y para cada estación, si el servicio responde. Los dispositivos aparecen luego en la pestaña **Descubrimiento**: añádalos.

## Dispositivos

- **Metro de Lisboa**: para cada línea (amarilla, azul, verde, roja), un valor _disruption_ (0 = servicio normal, 1 = con incidencias) y un texto _status_ (el mensaje del operador, en portugués), p. ej. _Blue line – disruption_.
- **CP _estación_** (uno por estación): _Next train in_ (minutos antes de la salida del próximo tren, retraso incluido), _Next train delay_ (retraso en minutos) y _Next train_ (p. ej. `16:53 IC 512 → Lisboa-Apolónia (+11 min)`). Un tren suprimido nunca es el «próximo tren»; sin tren en la ventana, el texto muestra `—`.

## Escenas y paneles

**Desencadenantes de escena**

- **Línea de metro con incidencias** / **Línea de metro restablecida**: filtro por líneas; variables: línea, nombre de la línea, mensaje del operador.
- **Tren con retraso**: un tren que para en una estación seguida lleva al menos el retraso configurado (una vez por tren); filtro por estación; variables: estación, número del tren, servicio, destino, hora prevista, retraso.
- **Tren suprimido**: un tren esperado en una estación seguida queda suprimido (una vez por tren); mismos filtro y variables, sin el retraso.

**Acciones de escena**

- **Consultar el estado de una línea de metro**: salidas _con incidencias_ (sí/no) y mensaje del operador — por ejemplo, enviarse un mensaje antes de salir si la línea azul tiene incidencias.
- **Consultar el próximo tren de CP**: para una estación, opcionalmente hacia un destino (`Sintra`); salidas tren encontrado, número, servicio, destino, hora prevista, minutos antes de la salida, retraso, número de trenes suprimidos y un resumen listo para enviar.

**Widget del panel**

**Transporte de Lisboa** muestra los próximos trenes de una estación (elegida en los ajustes del widget, si no la primera) con sus retrasos, el estado de las cuatro líneas de metro y un botón **Actualizar**.

## Conviene saber

- Los datos proceden de los sitios públicos de los operadores, sin garantía: un cambio no anunciado por su parte puede interrumpirlos hasta una actualización de la integración.
- El sitio de IP puede rechazar las peticiones de algunas redes: la prueba de conexión muestra entonces `HTTP 403` para las estaciones. El metro sigue funcionando.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/prohand/gladys-cp-metro-de-lisboa/issues).
