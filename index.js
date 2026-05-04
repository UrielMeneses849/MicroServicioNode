const { getObraXML, extractXML } = require('./services/getObraFromSOAP');
const axios = require('axios');
const path = require('path');
const generatePDF = require('./services/generatePDF');
const mergePDFs = require('./services/mergePDFs');
const { parseStringPromise, Builder } = require('xml2js');

async function run() {
const fs = require('fs');

  // 🔥 IDs de prueba
  const obras = ["OC310165","OC310161", "OC310162", "OC310163", "OC310164"];
  //  "OC321354", "OC321355", "OC999001", "OC310160", "OC310160-2"
  // Intentos nuevos: "OC321356", OC310163

  const generatedFiles = [];

  const baseURL = 'http://bimsa-ficha.local';

for (const id of obras) {

  console.log(`🔎 Consultando SOAP para ${id}...`);

  const soapResponse = await getObraXML(id);

  console.log("SOAP RAW:", soapResponse.slice(0, 300)); // ✅

  const xml = extractXML(soapResponse);

  console.log(xml ? 'XML OK' : 'XML FAIL');
  console.log("📏 XML LENGTH:", xml ? xml.length : 0);
  console.log("🧾 XML START:", xml ? xml.slice(0, 200) : 'NO XML');

  if (!xml) {
    console.log(`❌ XML inválido para ${id}`);
    continue;
  }

  console.log(`📦 XML obtenido`);

  // 🔥 PARSEAR XML Y SEPARAR OBRAS
  const parsed = await parseStringPromise(xml);
  let obrasList = parsed?.ROOT?.OBRAS || [];

  // Normalizar a array
  if (!Array.isArray(obrasList)) {
    obrasList = [obrasList];
  }

  console.log(`🧩 Obras encontradas: ${obrasList.length}`);

  for (const obra of obrasList) {

    const clave = obra?.proy_clave?.[0] || 'sin_clave';
    console.log(`⚙️ Procesando obra ${clave}`);

    const builder = new Builder({ headless: true });

    const singleXML = builder.buildObject({
      ROOT: {
        OBRAS: obra
      }
    });

    const outputPath = path.join(__dirname, 'output', `ficha_${clave}.pdf`);

    // 🔥 CACHE
    if (fs.existsSync(outputPath)) {
      console.log(`⚡ Ya existe PDF para ${clave}, se reutiliza`);
      generatedFiles.push(outputPath);
      continue;
    }

    const phpResponse = await axios({
      method: 'post',
      url: `${baseURL}/api/ficha`,
      data: singleXML,
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        'Content-Length': Buffer.byteLength(singleXML),
        'X-XML': 'true'
      },
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
      maxRedirects: 0,
      validateStatus: () => true,
      transformRequest: [(data) => data]
    });

    const html = typeof phpResponse.data === 'string'
      ? phpResponse.data
      : JSON.stringify(phpResponse.data);

    const safeHtml = typeof html === 'string' ? html : String(html || '');

    await generatePDF({
      html: safeHtml,
      outputPath
    });

    generatedFiles.push(outputPath);
  }
}

  // 🔥 UNIR PDFs SOLO SI HAY MÁS DE UNO
  if (generatedFiles.length > 1) {

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const finalPath = path.join(__dirname, 'output', `Reporte-${timestamp}.pdf`);

    console.log('Uniendo PDFs...');

    await mergePDFs(generatedFiles, finalPath);

    console.log('✅ PDF final generado:', finalPath);

  } else {
    console.log('📄 Solo una ficha, no se requiere merge.');
  }
}

run();
