#!/bin/bash
# iniciar-servidor.sh
# Script para iniciar el servidor del Sistema Comercializadora Bao

echo "================================================"
echo "  COMERCIALIZADORA BAO — Sistema de Gestión"
echo "================================================"
echo ""

# Buscar puerto disponible
PORT=8080
while lsof -ti:$PORT > /dev/null 2>&1; do
  PORT=$((PORT + 1))
done

echo "Iniciando servidor en puerto $PORT..."
echo ""
echo "  Abre tu navegador en:"
echo "  ➜  http://localhost:$PORT"
echo ""
echo "  Sistema listo para usar en MODO DEMO."
echo "  Para conectar con Supabase, edita: src/supabase.js"
echo ""
echo "Presiona Ctrl+C para detener el servidor."
echo "================================================"

# Cambiar al directorio del script
cd "$(dirname "$0")"

# Abrir navegador automáticamente (Linux)
if command -v xdg-open &> /dev/null; then
  sleep 1 && xdg-open "http://localhost:$PORT" &
fi

# Iniciar servidor Python
python3 -m http.server $PORT
