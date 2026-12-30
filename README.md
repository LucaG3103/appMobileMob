# Salute Watch

App Android che legge i dati del tuo **Amazfit Active 2** (sincronizzati dall'app **Zepp**) e li analizza,
senza abbonamento a Zepp Aura. I dati restano sul telefono.

## Come arrivano i dati

```
Amazfit Active 2 ──Bluetooth──▶ Zepp ──▶ Health Connect (Android) ──▶ Salute Watch
```

Zepp non ha un'API pubblica per altre app, ma copia i dati in **Health Connect**, il "contenitore" salute di Android.
L'app legge da lì: passi, distanza, calorie, battito, battito a riposo, HRV, SpO₂, sonno con fasi, allenamenti, peso.

### Configurazione (una volta sola)

1. Su Android 9–13 installa [Health Connect](https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata)
   dal Play Store (da Android 14 è già nel sistema).
2. In Zepp: **Profilo → Aggiungi account → Health Connect** e attiva tutte le categorie.
3. Installa l'APK di Salute Watch e premi **Consenti l'accesso ai dati**.
4. Apri Zepp di tanto in tanto: sincronizza l'orologio e passa i dati a Health Connect.

## Cosa fa

- **Oggi**: punteggio di recupero (sonno + battito a riposo + HRV rispetto alla tua media), passi con obiettivo,
  calorie, battito della giornata, SpO₂.
- **Sonno**: durata, fasi (profondo / leggero / REM / sveglio), efficienza, punteggio 0–100, ultime 2 settimane.
- **Tendenze**: grafici a 7 e 30 giorni di passi, sonno, battito a riposo, HRV, calorie, peso.
- **Analisi**: avvisi automatici, per esempio debito di sonno, orari irregolari, battito a riposo in aumento,
  SpO₂ bassa, serie di giorni sopra l'obiettivo, minuti di allenamento rispetto alle linee guida OMS.
- **Esporta JSON**: un riepilogo strutturato (`schema: salute-watch/v1`) da dare a un assistente IA o a un
  orchestratore. È il punto di aggancio previsto per collegare in futuro l'orologio a un'IA.

I punteggi sono calcolati dall'app (formule in `src/analysis/analyze.ts`) e sono indicativi: non sono quelli di Zepp
e non sostituiscono un medico.

## Scaricare l'APK

Ogni push e ogni pull request avviano la GitHub Action **Android APK**, che compila `salute-watch.apk`:

- da una pull request: tab **Actions** → ultima esecuzione → sezione *Artifacts* → `salute-watch-apk`;
- da `main`: pagina **Releases** del repository, ultimo `apk-N`.

Sul telefono consenti l'installazione da origini sconosciute. L'APK è firmato con la chiave di debug: va bene per
uso personale, non per il Play Store.

## Sviluppo

```bash
npm install
npm test            # test dell'analisi (Node)
npm run typecheck
npx expo start --web   # anteprima nel browser con dati demo
npx expo run:android   # build sul telefono (serve Android SDK)
```

Struttura:

- `src/health/healthConnect.ts`: lettura da Health Connect (`healthConnect.web.ts` usa dati demo).
- `src/analysis/`: tipi, punteggi, analisi ed esportazione, senza dipendenze da React Native.
- `src/screens/`: le quattro schermate. `App.tsx`: permessi, caricamento e barra in basso.

L'app non usa Expo Go: `react-native-health-connect` richiede una build nativa.
