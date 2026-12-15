const keys = [
  "title","description","period","mode","service","all","pickup","delivery","open","scheduled","closed","hours_missing",
  "journeys","converted","exits","active","pending","unavailable","switched","attempts","cash","online","expired","failed","unknown",
  "step","seen","eligible","exit","before","block","advanced","empty","loading","error","refresh","unlinked","note","days",
  "entry","destination","address","terms","menu","product","added","cart","methods","method_selected","checkout","schedule","schedule_done","contact","contact_done","review","submit",
  "coverage","minimum","coupon","phone","name","payment","price_changed","technical","help",
];

const copy = {
  es: [
    "Recorrido de compra","Solo visitas con medición aceptada. Cada recorrido cuenta una vez por negocio.","Últimos","Modalidad","Servicio","Todos","Recogida","Reparto","Abierto","Programable","Cerrado","Sin horarios",
    "Recorridos","Con pedido","Salidas estimadas","En curso","Pago sin resolver","Sin servicio","Cambio de tienda","Intentos","Efectivo","Cobros online","Caducados","Fallidos","Sin resultado fiable",
    "Paso","Vistos","Evaluables","Salidas","Periodo anterior","Bloqueo","Avanzaron después","Sin datos","Cargando…","No se pudo cargar el recorrido.","Actualizar","Pedidos web sin recorrido vinculado en el periodo y tienda, sin filtros de modalidad ni servicio",
    "Salida estimada tras 30 min sin actividad. Se excluyen recorridos abiertos, pagos pendientes, cambios de tienda y falta de servicio. Los pasos opcionales solo cuentan si se muestran. La columna anterior compara la tasa de salida con los mismos días previos.","días",
    "Entrada","Destino","Dirección","Condiciones","Carta","Producto","Añadido","Carrito","Métodos de pago","Método elegido","Continuar","Horario","Horario elegido","Contacto","Contacto validado","Revisión en efectivo","Envío del pedido",
    "Cobertura","Mínimo","Cupón","Teléfono","Nombre","Pago","Cambio de precio","Error técnico","Las salidas se asignan al último paso observado. Un bloqueo no demuestra la causa de la salida. Los intentos pueden repetirse. El efectivo cuenta pedidos aceptados.",
  ],
  en: [
    "Checkout journey","Only visits with analytics enabled. Each journey counts once per business.","Last","Method","Service","All","Pickup","Delivery","Open","Scheduled only","Closed","No hours",
    "Journeys","With order","Estimated exits","Active","Unresolved payment","No service","Changed store","Attempts","Cash","Paid online","Expired","Failed","Unclear outcome",
    "Step","Seen","Eligible","Exits","Previous period","Blocker","Advanced later","No data","Loading…","Could not load journeys.","Refresh","Web orders without a linked journey for this period and store, across all methods and service states",
    "Exits are estimated after 30 minutes of inactivity. Excludes active journeys, unresolved payments, store switches and unavailable service. Optional steps count only when shown. Previous rate covers the preceding period of equal length.","days",
    "Entry","Destination","Address","Terms","Menu","Product","Added","Cart","Payment methods","Method selected","Continue","Time slot","Time selected","Contact","Contact validated","Cash review","Order submission",
    "Coverage","Minimum","Coupon","Phone","Name","Payment","Price change","Technical error","Exits use the last observed step. A blocker does not prove why someone left. Attempts may repeat. Cash counts accepted orders.",
  ],
  it: [
    "Percorso di acquisto","Solo visite con analisi accettata. Ogni percorso conta una volta per attività.","Ultimi","Modalità","Servizio","Tutti","Ritiro","Consegna","Aperto","Programmabile","Chiuso","Senza orari",
    "Percorsi","Con ordine","Uscite stimate","In corso","Pagamento da verificare","Senza servizio","Cambio negozio","Tentativi","Contanti","Pagati online","Scaduti","Falliti","Esito incerto",
    "Passaggio","Visti","Valutabili","Uscite","Periodo precedente","Blocco","Avanzati dopo","Nessun dato","Caricamento…","Impossibile caricare i percorsi.","Aggiorna","Ordini web senza percorso nel periodo e negozio, senza filtri su modalità o servizio",
    "Uscita stimata dopo 30 minuti di inattività. Esclusi percorsi attivi, pagamenti in sospeso, cambi di negozio e servizio non disponibile. I passaggi opzionali contano solo se mostrati. Il tasso precedente copre lo stesso numero di giorni prima.","giorni",
    "Ingresso","Destinazione","Indirizzo","Condizioni","Menu","Prodotto","Aggiunta","Carrello","Metodi di pagamento","Metodo scelto","Continua","Orario","Orario scelto","Contatto","Contatto validato","Verifica contanti","Invio ordine",
    "Copertura","Minimo","Buono","Telefono","Nome","Pagamento","Cambio di prezzo","Errore tecnico","Le uscite usano l’ultimo passaggio osservato. Un blocco non prova la causa. I tentativi possono ripetersi. I contanti contano gli ordini accettati.",
  ],
  fr: [
    "Parcours d’achat","Visites avec accord uniquement. Chaque parcours compte une fois par commerce.","Période","Mode","Service","Tous","Retrait","Livraison","Ouvert","Sur réservation","Fermé","Sans horaires",
    "Parcours","Avec commande","Sorties estimées","En cours","Paiement à vérifier","Indisponible","Changement de magasin","Tentatives","Espèces","Payés en ligne","Expirées","Échecs","Résultat incertain",
    "Étape","Vues","Éligibles","Sorties","Période précédente","Blocage","Ont continué","Aucune donnée","Chargement…","Parcours indisponibles.","Actualiser","Commandes web sans parcours pour ce magasin et cette période, tous modes et services",
    "Sortie estimée après 30 minutes d’inactivité. Hors parcours actifs, paiements en attente, changements de magasin et service indisponible. Étapes facultatives comptées si affichées. Le taux précédent couvre autant de jours avant cette période.","jours",
    "Entrée","Destination","Adresse","Conditions","Carte","Produit","Ajout","Panier","Moyens de paiement","Moyen choisi","Continuer","Créneau","Créneau choisi","Coordonnées","Coordonnées validées","Vérification espèces","Envoi de commande",
    "Zone","Minimum","Coupon","Téléphone","Nom","Paiement","Changement de prix","Erreur technique","La sortie correspond à la dernière étape observée. Un blocage ne prouve pas sa cause. Plusieurs tentatives sont possibles. Les espèces comptent les commandes acceptées.",
  ],
  pt: [
    "Percurso de compra","Apenas visitas com consentimento. Cada percurso conta uma vez por negócio.","Últimos","Modalidade","Serviço","Todos","Recolha","Entrega","Aberto","Agendável","Fechado","Sem horários",
    "Percursos","Com pedido","Saídas estimadas","Em curso","Pagamento por resolver","Sem serviço","Mudança de loja","Tentativas","Dinheiro","Pagos online","Expiradas","Falhas","Resultado incerto",
    "Passo","Vistos","Elegíveis","Saídas","Período anterior","Bloqueio","Avançaram depois","Sem dados","A carregar…","Não foi possível carregar os percursos.","Atualizar","Pedidos web sem percurso no período e loja, sem filtros de modalidade ou serviço",
    "Saída estimada após 30 minutos de inatividade. Exclui percursos ativos, pagamentos pendentes, mudanças de loja e serviço indisponível. Passos opcionais contam apenas se apresentados. A taxa anterior cobre igual número de dias antes deste período.","dias",
    "Entrada","Destino","Morada","Condições","Ementa","Produto","Adicionado","Carrinho","Métodos de pagamento","Método escolhido","Continuar","Horário","Horário escolhido","Contacto","Contacto validado","Revisão em dinheiro","Envio do pedido",
    "Cobertura","Mínimo","Cupão","Telefone","Nome","Pagamento","Alteração de preço","Erro técnico","A saída usa o último passo observado. Um bloqueio não prova a causa. Pode haver várias tentativas. O dinheiro conta pedidos aceites.",
  ],
};
export const funnelCopy = language => Object.fromEntries(keys.map((key,i) => [key, (copy[language] || copy.es)[i]]));
