const serverSetup = {
  title: 'Unter welcher Adresse ist der Server erreichbar?',
  intro: 'Agents und Browser verbinden sich über diese Adresse. Nimm die Adresse aus deinem Netzwerk, nicht die des Docker Containers.',
  label: 'Adresse des Servers',
  hint: 'Zum Beispiel http://192.168.10.10:3000 oder https://controlsphere.example.com',
  detected: 'Vorschlag:',
  useDetected: '{url} übernehmen',
  save: 'Speichern und weiter',
  saved: 'Gespeichert. Es geht gleich weiter.',
  later: 'Du kannst die Adresse später unter System ändern.',
  errors: {
    invalid: 'Die Adresse muss mit http:// oder https:// beginnen.',
    forbidden: 'Nur Administratoren können die Adresse ändern.',
    saveFailed: 'Die Adresse wurde nicht gespeichert. Bitte versuch es noch einmal.',
    unreachable: 'Der Server ist nicht erreichbar. Bitte versuch es gleich noch einmal.',
  },
}

export default serverSetup
