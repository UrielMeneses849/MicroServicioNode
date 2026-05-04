const puppeteer = require('puppeteer');
const path = require('path');

async function generatePDF({ html, outputPath }) {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();

  await page.setContent(html, {
    waitUntil: 'networkidle0'
  });

  await new Promise(resolve => setTimeout(resolve, 1000));

  await page.pdf({
    path: outputPath,
    format: 'A4',
    printBackground: true
  });

  await browser.close();

  return outputPath;
}

module.exports = generatePDF;