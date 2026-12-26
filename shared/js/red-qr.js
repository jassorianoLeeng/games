let qrGenerado = false;

function pintarQREnPantalla(urlDestino, mensajeSuperior) {
    if (qrGenerado) return;
    qrGenerado = true;

    const ipDetectada = obtenerURLBaseLocal();

    document.getElementById('webrtc-flow').innerHTML = `
        <p style="text-align:center; font-weight:bold; color:#059669;">${mensajeSuperior}</p>
        <div id="qr-box" style="background:#fff; padding:16px; border-radius:10px; text-align:center; margin:10px auto; display:inline-block;"></div>
        <div style="background:#f1f5f9; border:1px solid #cbd5e1; padding:6px; border-radius:6px; font-family:monospace; font-size:0.8em; color:#0f172a; margin:6px 0; word-break:break-all;">
            🌐 URL: <strong>${ipDetectada}</strong> (Nivel ${nivelActual})
        </div>

        <div style="margin-top:15px; padding-top:12px; border-top:1px dashed #cbd5e1; text-align:center;">
            <p style="font-size:0.85em; color:#1e293b; margin-bottom:8px;">
                <strong>2. Cuando el Android muestre su QR:</strong><br>
                Aléjate un palmo, enfoca bien y hazle una foto:
            </p>
            <label for="input-foto-qr" style="display:inline-block; background:#059669; color:#fff; font-weight:bold; padding:12px 18px; border-radius:25px; cursor:pointer; font-size:0.95em; box-shadow:0 4px 10px rgba(5,150,105,0.3);">
                📷 Escanear QR del Android
            </label>
            <input type="file" id="input-foto-qr" accept="image/*" capture="environment" style="display:none;" onchange="leerQRDesdeFoto(this)">
            <p id="estado-escaneo" style="font-size:0.8em; font-weight:bold; color:#2563eb; margin-top:8px; text-align:left;"></p>
        </div>
    `;

    new QRCode(document.getElementById("qr-box"), {
        text: urlDestino,
        width: 240,
        height: 240,
        correctLevel: QRCode.CorrectLevel.L
    });
}

function aplicarAltoContraste(imageData) {
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
        const gris = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const valor = gris > 128 ? 255 : 0;
        d[i] = d[i + 1] = d[i + 2] = valor;
    }
    return imageData;
}

function leerQRDesdeFoto(input) {
    if (!input.files || !input.files[0]) return;
    const estado = document.getElementById('estado-escaneo');
    estado.style.color = "#2563eb";
    estado.innerHTML = "1️⃣ Foto recibida (" + Math.round(input.files[0].size / 1024) + " KB)...<br>";

    if (typeof jsQR === 'undefined') {
        estado.style.color = "#ef4444";
        estado.innerHTML += "❌ ERROR: La librería jsQR no está cargada.";
        return;
    }

    const urlImagen = URL.createObjectURL(input.files[0]);
    const img = new Image();

    img.onload = function () {
        estado.innerHTML += "2️⃣ Analizando imagen...<br>";

        setTimeout(() => {
            try {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
                canvas.width = Math.floor(img.width * escala);
                canvas.height = Math.floor(img.height * escala);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                let imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                let code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: "attemptBoth" });

                if (!code) {
                    const contrasteData = aplicarAltoContraste(ctx.getImageData(0, 0, canvas.width, canvas.height));
                    code = jsQR(contrasteData.data, contrasteData.width, contrasteData.height, { inversionAttempts: "attemptBoth" });
                }

                if (!code) {
                    const cw = Math.floor(canvas.width * 0.7);
                    const ch = Math.floor(canvas.height * 0.7);
                    const cx = Math.floor((canvas.width - cw) / 2);
                    const cy = Math.floor((canvas.height - ch) / 2);
                    const recorteData = aplicarAltoContraste(ctx.getImageData(cx, cy, cw, ch));
                    code = jsQR(recorteData.data, recorteData.width, recorteData.height, { inversionAttempts: "attemptBoth" });
                }

                URL.revokeObjectURL(urlImagen);

                if (code && code.data && code.data.startsWith('R|')) {
                    estado.style.color = "#059669";
                    estado.innerHTML += "✅ 6️⃣ ¡QR ligero leído! Enlazando con iOS...<br>";

                    const resp = desempaquetarRespuestaLigera(code.data);
                    if (resp) {
                        peerConnection.setRemoteDescription(new RTCSessionDescription(resp))
                            .then(() => {
                                estado.innerHTML += "🚀 7️⃣ ¡Túnel WebRTC enlazado!";
                            })
                            .catch(err => {
                                estado.style.color = "#ef4444";
                                estado.innerHTML += "❌ Error paso 7: " + err.message;
                            });
                    } else {
                        estado.style.color = "#ef4444";
                        estado.innerHTML += "❌ Error al reconstruir datos del QR.";
                    }
                } else {
                    estado.style.color = "#ef4444";
                    estado.innerHTML += "❌ No se detectó QR válido. Baja el brillo del rival y aléjate un palmo.";
                }
            } catch (err) {
                estado.style.color = "#ef4444";
                estado.innerHTML += "❌ Error interno: " + err.message;
            }
            input.value = "";
        }, 50);
    };

    img.src = urlImagen;
}
