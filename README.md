# 💌 Love Letter — Multijugador Online

Implementación completa del juego de cartas **Love Letter** para 2–6 jugadores en tiempo real, usando Node.js + Socket.io en el backend y HTML/CSS/JS vanilla en el frontend.

---

## 🚀 Instalación y ejecución local

### Requisitos previos
- [Node.js](https://nodejs.org/) v16 o superior
- npm (incluido con Node.js)

### Pasos

```bash
# 1. Clonar o descomprimir el proyecto
cd love-letter

# 2. Instalar dependencias
npm install

# 3. Iniciar el servidor
npm start

# 4. Abrir en el navegador
# http://localhost:3000
```

Para desarrollo con recarga automática:
```bash
npm run dev
```

---

## 🎮 Cómo jugar

1. **Crear sala**: Ingresa tu nombre, elige los tokens necesarios para ganar y haz clic en "Crear sala nueva".
2. **Compartir código**: Comparte el código de 5 letras con tus amigos.
3. **Unirse**: Los demás jugadores ingresan el código en "Unirse a sala".
4. **Iniciar**: El anfitrión hace clic en "Iniciar partida" cuando estén todos listos.

### Reglas básicas
- Cada jugador empieza con **1 carta** en la mano.
- En tu turno: **roba una carta** y luego **juega una** de las dos.
- Objetivo por ronda: ser el último en pie, o tener la carta de mayor valor cuando se agote el mazo.
- Gana la partida quien acumule el número de tokens configurado.

### Las cartas

| Carta | Valor | Efecto |
|-------|-------|--------|
| Guardia | 1 | Adivina la carta de otro jugador. Si aciertas, lo eliminas. |
| Sacerdote | 2 | Mira en secreto la mano de otro jugador. |
| Barón | 3 | Compara cartas con otro jugador. El que tenga menor valor es eliminado. |
| Doncella | 4 | Estás protegido de efectos hasta tu próximo turno. |
| Príncipe | 5 | Un jugador (incluso tú) descarta su mano y roba otra carta. |
| Rey | 6 | Intercambia tu mano con la de otro jugador. |
| Condesa | 7 | **Debes jugarla** si tienes el Rey (6) o el Príncipe (5) en mano. |
| Princesa | 8 | Si juegas o descartas esta carta, eres eliminado. |

---

## 🌐 Deploy en Render (gratuito)

1. Sube el proyecto a un repositorio de GitHub.
2. Ve a [render.com](https://render.com) y crea una cuenta gratuita.
3. Crea un nuevo **Web Service**:
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Environment**: Node
4. ¡Listo! Render te dará una URL pública.

> **Nota**: En la URL de producción, Socket.io se conecta automáticamente a la misma URL del servidor.

---

## 📁 Estructura del proyecto

```
love-letter/
├── package.json
├── README.md
├── server/
│   └── index.js       ← Servidor Node.js + Socket.io + lógica del juego
└── client/
    └── index.html     ← Frontend completo (HTML + CSS + JS vanilla)
```

---

## 🔧 Configuración

| Variable | Por defecto | Descripción |
|----------|-------------|-------------|
| `PORT`   | `3000`      | Puerto del servidor |

Ejemplo con puerto personalizado:
```bash
PORT=8080 npm start
```

---

## ✨ Características

- ✅ Multijugador en tiempo real (2–6 jugadores)
- ✅ Salas privadas con código de 5 caracteres
- ✅ Todas las cartas con sus efectos oficiales
- ✅ Sistema de rondas y tokens de afecto
- ✅ Historial de acciones
- ✅ Chat entre jugadores
- ✅ Indicadores de turno, protección y eliminación
- ✅ Revelación privada (Sacerdote) vía socket privado
- ✅ Responsive (móvil y escritorio)
- ✅ Diseño elegante inspirado en cartas medievales
