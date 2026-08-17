# Caja Rincón

Aplicación de caja registradora con cuentas reales, animaciones inspiradas en Apple/Emil Kowalski, y persistencia en base de datos.

## Stack

- **Backend:** Node.js + Express (`server.js`) — registro/login con contraseñas hasheadas (bcrypt), sesiones por cookie firmada (JWT), envío de correo de confirmación vía Resend, persistencia de ventas.
- **Base de datos:** PostgreSQL en Supabase (tablas `accounts` y `sales`, con Row Level Security activada — solo el backend, con la `service_role key`, puede leer/escribir).
- **Frontend:** HTML/CSS/JS estático servido por el propio backend (`public/`), sin frameworks — física de resortes hecha a mano para los gestos (arrastre de la hoja de pago, vuelo del producto al ticket, etc).
- **Correo transaccional:** Resend.

## Variables de entorno requeridas

Ver `.env.example`. En producción (Render) se configuran como variables de entorno del servicio, nunca se suben al repositorio.

## Desarrollo local

```bash
npm install
cp .env.example .env   # y rellena los valores
npm start
```
