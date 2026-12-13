/**
 * Cucina: API per la web app del menu e della spesa.
 * È un progetto Apps Script separato da quello dell'app Allenamento:
 * apre il Google Sheet "Ricettario Fitness" tramite il suo ID.
 * Ogni richiesta deve portare il TOKEN salvato nelle proprietà dello script.
 */

const SHEET_ID = '1ELsDtcK3Yozxv_-FUQ54JHBcdcaVM33LnSwtJLqpZBs';

function doGet(e) {
  return handle_(e.parameter || {});
}

function doPost(e) {
  let body = {};
  try {
    body = JSON.parse((e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return out_({ ok: false, error: 'Richiesta non valida' });
  }
  return handle_(body);
}

function handle_(p) {
  const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!token || p.token !== token) return out_({ ok: false, error: 'Token non valido' });
  try {
    switch (p.action) {
      case 'data': return out_({ ok: true, data: data_() });
      case 'toggleSpesa': return out_(toggleSpesa_(p));
      case 'togglePrep': return out_(togglePrep_(p));
      default: return out_({ ok: false, error: 'Azione sconosciuta' });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function book_() {
  return SpreadsheetApp.openById(SHEET_ID);
}

function values_(name) {
  const sh = book_().getSheetByName(name);
  if (!sh) throw new Error('Manca la scheda ' + name);
  const last = sh.getLastRow();
  const cols = sh.getLastColumn();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, cols).getValues();
}

function num_(x) {
  return typeof x === 'number' ? x : null;
}

function str_(x) {
  return x === null || x === undefined ? '' : String(x);
}

function data_() {
  // Ricette: A Piatto, B Pasto, C kcal, D Proteine, E Tempo, F Ingredienti, G Come si fa,
  // H Proteina principale, I Frigo, J Congelabile, K Costo, L Provato, M Voto, N Note.
  const ricette = values_('Ricette').filter(function (r) { return r[0]; }).map(function (r) {
    return {
      nome: str_(r[0]), pasto: str_(r[1]), kcal: num_(r[2]), proteine: num_(r[3]),
      tempo: num_(r[4]), ingredienti: str_(r[5]), come: str_(r[6]), proteina: str_(r[7]),
      frigo: num_(r[8]), congelabile: r[9] === true, costo: num_(r[10]),
      provato: r[11] === true, voto: num_(r[12]), note: str_(r[13])
    };
  });

  // Menu settimana: A Giorno, B Pranzo, C Cena, D Colazione, E Spuntino mattina,
  // F Spuntino pomeriggio, G kcal, H Proteine, I Da dove.
  const menu = values_('Menu settimana').filter(function (r) { return r[0]; }).map(function (r) {
    return {
      giorno: str_(r[0]), pranzo: str_(r[1]), cena: str_(r[2]), colazione: str_(r[3]),
      spuntino1: str_(r[4]), spuntino2: str_(r[5]), kcal: num_(r[6]), proteine: num_(r[7]),
      daDove: str_(r[8])
    };
  });

  // Spesa: A Prodotto, B Quantità, C Per, D Preso. Una riga senza casella è un titolo di reparto.
  const spesa = values_('Spesa').map(function (r, i) {
    return {
      row: i + 2, prodotto: str_(r[0]), quantita: str_(r[1]), per: str_(r[2]),
      preso: r[3] === true,
      haCasella: (r[3] === true || r[3] === false) && (str_(r[1]) !== '' || str_(r[2]) !== '')
    };
  }).filter(function (r) { return r.prodotto; });

  // Preparazione (facoltativa): A Quando, B Cosa prepari, C Porzioni, D Tempo, E Come organizzarti, F Fatto.
  let preparazione = [];
  if (book_().getSheetByName('Preparazione')) {
    preparazione = values_('Preparazione').map(function (r, i) {
      return {
        row: i + 2, quando: str_(r[0]), cosa: str_(r[1]), porzioni: str_(r[2]),
        tempo: str_(r[3]), come: str_(r[4]), fatto: r[5] === true
      };
    }).filter(function (r) { return r.quando || r.cosa; });
  }

  return { ricette: ricette, menu: menu, spesa: spesa, preparazione: preparazione };
}

function togglePrep_(p) {
  const sh = book_().getSheetByName('Preparazione');
  const row = Number(p.row);
  if (!sh || !(row >= 2)) return { ok: false, error: 'Riga non valida' };
  if (str_(sh.getRange(row, 2).getValue()) !== p.cosa) {
    return { ok: false, error: 'Le preparazioni sono cambiate: ricarica' };
  }
  sh.getRange(row, 6).setValue(p.fatto === true);
  return { ok: true };
}

function toggleSpesa_(p) {
  const sh = book_().getSheetByName('Spesa');
  const row = Number(p.row);
  if (!(row >= 2)) return { ok: false, error: 'Riga non valida' };
  if (str_(sh.getRange(row, 1).getValue()) !== p.prodotto) {
    return { ok: false, error: 'La lista della spesa è cambiata: ricarica' };
  }
  sh.getRange(row, 4).setValue(p.preso === true);
  return { ok: true };
}
