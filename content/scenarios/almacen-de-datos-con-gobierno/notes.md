# Notas del autor · almacen-de-datos-con-gobierno

## Intención pedagógica
- Nivel 300: un almacén de datos para BI donde el problema no es solo mover datos, sino **gobernarlos**. Cubre DEA-C01 (dominios 2, 3 y 4: almacenamiento, operación y seguridad/gobierno de datos) y el dominio 5 de SCS-C03 (protección de datos).
- Tres restricciones `hard` (datos personales, claves propias, auditoría) para que las confusiones del grupo `security-findings` y de `audit-and-monitoring` sean rojas con `violates`, y metas `soft` (ETL confiable, BI rápido, operación simple) para los naranjas.
- La pareja **monitoreo vs auditoría** aparece dos veces a propósito, cruzada: el servicio de auditoría es rojo en el casillero de alarmas y el de monitoreo es rojo en el de auditoría.
- El aviso al equipo es un nodo fijo (tema de notificaciones) para no sumar un casillero más y mantener el foco en la alarma.

## Decisiones de calibración
- **SQL sin servidores sobre el lago en el casillero del almacén = naranja** por `fast-bi`: cumple las restricciones (cifra con claves propias y se puede limitar el acceso), pero con decenas de usuarios y cruces pesados todo el día rinde mejor un almacén con los datos cargados. Discutible si el jugador piensa en un "lakehouse".
- **EMR = naranja** por `simple-ops`: hace el mismo ETL; pierde por gestión de clúster.
- **Programador de eventos en el casillero de orquestación = naranja**: es el que dispara el flujo cada noche (lo dice la descripción de la arista e3), pero no coordina pasos dependientes.
- **Función para el ETL = rojo sin `violates`**: el límite de 15 minutos por invocación es real, pero ninguna restricción `hard` lo prohíbe; se deja como rojo explicado.
- **GuardDuty, Inspector, Security Hub y AWS Config en el casillero de datos sensibles = rojo con `violates: [protect-pii]`**: ninguno inspecciona el contenido de los objetos. Security Hub es el más discutible porque muestra los hallazgos de datos sensibles, pero no los genera.

## TODO(verificar)
- TODO(verificar): que el enmascaramiento dinámico de Redshift esté disponible en todas las modalidades (aprovisionado y sin servidores).

## Pendiente
- [ ] Validar enlaces con el job de link-check (L017).
- [ ] Jugarlo en preview y medir el tiempo real (`estimatedMinutes`).
