// Floodlight 27. All squads, ratings, kit combinations and badge designs are original.
(() => {
  'use strict';
  const F = globalThis.FL ??= {};
  if (typeof module!=='undefined' && module.exports) require('./ratings.js');

  // Code, country, overall, shirt/trim/shorts, crest motif, display name.
  const originals = [
    ['LEM','ENG',86,'db173e ffd78b 5b0f28','fire','London Ember'],
    ['PAR','FRA',86,'1655eb 95f8ff f1f6ff','orbit','Paris Orbit'],
    ['MML','ENG',80,'559ee6 0b2545 0b2545','wheel','Manchester Mill'],
    ['NIR','ENG',78,'252933 bbd1df 10121a','forge','Newcastle Irons'],
    ['GLC','SCO',78,'157952 f7ede0 e3e4e7','spire','Glasgow Cairn'],
    ['LFD','ENG',83,'cf5522 ffd07f 171920','forge','Liverpool Foundry'],
    ['CTI','WAL',72,'1999b2 f9fdff 12294b','wave','Cardiff Tides'],
    ['DLN','IRL',73,'0e9a61 fbc441 0c3f39','fire','Dublin Lanterns'],
    ['LYR','FRA',79,'e9f1ff 2458b6 244e93','wave','Lyon Rivage'],
    ['MMI','FRA',81,'68dbed 213169 ffffff','wind','Marseille Mistral'],
    ['MCB','ESP',87,'3424bf fff6d9 fff6d9','star','Madrid Cobalto'],
    ['BBR','ESP',85,'e86b52 23225a 242056','wind','Barcelona Brisa'],
    ['BON','ESP',78,'a42748 91f0bb 101c2d','wave','Bilbao Onda'],
    ['PDO','POR',82,'163568 edcb5b e8edf9','wheel','Porto Dourado'],
    ['LAZ','POR',81,'00a6e1 f8fbfa 153960','kite','Lisbon Azul'],
    ['ACU','NED',80,'f08d20 132036 142433','wind','Amsterdam Current'],
    ['RAT','NED',79,'1c7a58 b4fb76 0c352b','globe','Rotterdam Atlas'],
    ['BPR','BEL',76,'6333a4 eac8ff 291743','kite','Brussels Prism'],
    ['BPL','GER',82,'e42069 190f29 190f29','bolt','Berlin Puls'],
    ['MKR','GER',84,'364b61 f5be4a 112235','crown','Munich Krone'],
    ['MFU','ITA',84,'231b51 f6ed54 15153a','bolt','Milano Fulmine'],
    ['TVE','ITA',82,'86203c fcd089 f5e9d3','wind','Torino Vento'],
    ['RSO','ITA',81,'ffbf1e 75132a 75132a','sun','Roma Solare'],
    ['NSI','ITA',79,'19759c 9deee8 f3fdff','wave','Napoli Sirena'],
    ['ONO','NOR',74,'212f50 e7f1fc e7f1fc','peak','Oslo North'],
    ['CAU','DEN',76,'00a68d 112657 112657','star','Copenhagen Aurora'],
    ['SFR','SWE',75,'f2ce42 2859a6 2859a6','peak','Stockholm Frost'],
    ['IBO','TUR',80,'92224e ffe56d 3b1235','spire','Istanbul Bosporus'],
    ['ZAG','CRO',78,'f7eeee bb2145 162063','kite','Zagreb Echo'],
    ['ZSU','SUI',75,'dd2355 fff8ec fff8ec','peak','Zürich Summit'],
    ['NYV','USA',78,'102950 f59432 102950','spire','New York Vault'],
    ['MEL','CAN',76,'245ecc c7f5ef 152d64','kite','Montréal Élan'],
    ['TGA','CAN',75,'dd2141 211b2d 211b2d','wind','Toronto Gale'],
    ['VBR','CAN',74,'156079 a8f3c8 eeeaf7','wave','Vancouver Breakers'],
    ['LAC','USA',77,'653abe f2efca 321c65','orbit','Los Angeles Comets'],
    ['MXS','MEX',79,'fab72e 0e7162 0e5347','sun','Mexico City Sol'],
    ['BAT','ARG',82,'177ccb f7f0cd 0d264e','star','Buenos Aires Tango'],
    ['RMA','BRA',82,'17ae7d f9d546 11463c','wave','Rio Maré'],
    ['SPV','BRA',81,'137648 d9ef87 e8f0da','spire','São Paulo Verde'],
    ['BAL','COL',76,'ffa128 162663 162663','peak','Bogotá Alto'],
    ['CAT','MAR',77,'0b866b f6cd68 eaf3e7','globe','Casablanca Atlas'],
    ['DBA','SEN',75,'f3d33f 184b37 184b37','tree','Dakar Baobab'],
    ['LTH','NGA',74,'1c493a bcf43b 111d1a','bolt','Lagos Thunder'],
    ['LET','GAB',72,'1e7547 ffde45 2655b3','star','Libreville Étoile'],
    ['CTH','RSA',75,'eb6236 194264 194264','peak','Cape Town Heights'],
    ['THZ','JPN',78,'2d235d fe8d90 22143e','sun','Tokyo Horizon'],
    ['SSG','KOR',77,'cf183f a4f0ff 0c1736','bolt','Seoul Surge'],
    ['SSA','AUS',76,'51bdef 0f3352 f7fafa','kite','Sydney Sail']
  ];

  // Club names identify team choices. No official crests, uniforms or player data.
  const namedClubs = [
    ['ARS','ENG',87,'bf2342 f6c36f 2b1534','spire','Arsenal'],
    ['CHE','ENG',84,'233fb9 8deae5 102762','kite','Chelsea'],
    ['LIV','ENG',87,'c41635 f5e99c 541327','fire','Liverpool'],
    ['MCI','ENG',89,'77c5e8 133d83 133d83','wave','Manchester City'],
    ['MUN','ENG',84,'e32236 f9f1cb 271b2b','star','Manchester United'],
    ['TOT','ENG',82,'f2f5ff 122f61 1c306c','peak','Tottenham Hotspur'],
    ['PSG','FRA',89,'1b2370 f94b65 131632','orbit','Paris Saint-Germain'],
    ['OMA','FRA',81,'dff6ff 076cba 1575bf','wave','Marseille'],
    ['OLY','FRA',79,'f5f2ef 2d4289 8a2644','spire','Lyon'],
    ['ASM','FRA',80,'e6453b f7edd6 571835','kite','Monaco'],
    ['FCB','ESP',89,'3c27a6 f76484 2b1952','sun','Barcelona'],
    ['RMD','ESP',90,'fcf8ff 7956d2 e7ddff','star','Real Madrid'],
    ['ATM','ESP',85,'da2c45 e9d4bc 162977','globe','Atlético Madrid'],
    ['SEV','ESP',79,'f1ece4 992449 771130','orbit','Sevilla'],
    ['ATH','ESP',82,'cc294f eaf8ff 19163e','forge','Athletic Club'],
    ['BAY','GER',89,'db203f b7e3f9 361422','peak','Bayern Munich'],
    ['BVB','GER',84,'f5db31 161621 161621','bolt','Borussia Dortmund'],
    ['B04','GER',84,'241d38 e6563b 171b2f','wind','Bayer Leverkusen'],
    ['SGE','GER',81,'dc2551 191e24 191e24','wheel','Eintracht Frankfurt'],
    ['MIL','ITA',84,'cc2039 19151b 181821','spire','AC Milan'],
    ['INT','ITA',87,'173cc1 8ddbd8 141a33','globe','Inter Milan'],
    ['JUV','ITA',85,'f2f3f8 161520 161520','kite','Juventus'],
    ['NAP','ITA',85,'1ba5dc fff2cb 093981','wave','Napoli'],
    ['ROM','ITA',81,'9f273d f1bd50 481027','sun','Roma']
  ];

  // National palettes and heraldry are stylised flag motifs, not federation marks.
  // Country code, label, overall, shirt/trim/shorts, name bank, flag design.
  const nations = {
    Europe: [
      ['ENG','England',88,'f7f9ff 17315e 132952','en','cross ffffff d41835'],
      ['FRA','France',90,'203db4 fff8ef eeefff','fr','v 16429c ffffff ed3348'],
      ['ESP','Spain',90,'dd1a32 fccc28 1f285c','es','spain'],
      ['GER','Germany',87,'f8f7ef 1b2328 171922','de','h 161924 e42237 fbd039'],
      ['NED','Netherlands',86,'ff7616 162649 ff7212','nl','h c52a3d ffffff 234b99'],
      ['POR','Portugal',88,'cc152d efd161 0a744b','pt','portugal'],
      ['BEL','Belgium',84,'d31e3c ffdf58 211b22','nl','v 121316 fadc33 e12739'],
      ['SCO','Scotland',78,'152859 eaf2ff 152859','en','saltire 1768b7 ffffff'],
      ['WAL','Wales',77,'d11b3e fbe8bf fbe8bf','en','wales'],
      ['IRL','Ireland',75,'048c5a f4f5e8 f4f5e8','en','v 129466 ffffff ff852d'],
      ['DEN','Denmark',81,'d71942 f7f4eb f7f4eb','nord','cross c80d38 ffffff'],
      ['NOR','Norway',81,'dc1932 eef6ff 15275a','nord','norway'],
      ['SWE','Sweden',80,'ffdc36 1350a7 1350a7','nord','cross 1363aa fcd533'],
      ['ISL','Iceland',74,'1252b6 f1efeb 173189','nord','iceland'],
      ['POL','Poland',79,'f7f5f2 e41441 d5133b','pl','h ffffff dd1746'],
      ['CRO','Croatia',83,'ee2944 f8f5f0 16255b','balkan','croatia'],
      ['SRB','Serbia',80,'c62137 f4dfbb 0c3477','balkan','h c7243e 163f83 ffffff'],
      ['HUN','Hungary',78,'c72142 fdf1e3 f4efe5','hu','h d13041 ffffff 26815b'],
      ['ITA','Italy',85,'1255d0 f7fbff f7fbff','it','v 0d9160 ffffff e53042'],
      ['SUI','Switzerland',82,'ed1c32 f7f7f7 d81531','de','swiss'],
      ['TUR','Türkiye',82,'e12239 fcfafa fcfafa','tr','turkey'],
      ['AUT','Austria',80,'ef2542 ffffff ffffff','de','h e41f40 ffffff e41f40'],
      ['CZE','Czechia',78,'d01a32 f8f5ef 0e3a89','cz','czechia'],
      ['UKR','Ukraine',79,'ffda27 1562c6 1669bb','ua','h 1469c1 fdda37']
    ],
    'South America': [
      ['ARG','Argentina',90,'8bd1f2 fffaf3 111826','lat','argentina'],
      ['BRA','Brazil',89,'ffde29 0b8647 1551af','pt','brazil'],
      ['URU','Uruguay',84,'75c8f2 171c28 171c28','lat','uruguay'],
      ['COL','Colombia',84,'ffcd27 163e87 143e85','lat','colombia'],
      ['CHI','Chile',76,'d82239 fdfcfc 1c398a','lat','chile'],
      ['PER','Peru',76,'fafafa ed2333 f5f3f2','lat','v d62236 ffffff d62236'],
      ['PRY','Paraguay',78,'d8223d f7f5f1 1340a4','lat','h d92236 ffffff 164695'],
      ['ECU','Ecuador',81,'ffe13d 162f56 162f56','lat','ecuador'],
      ['VEN','Venezuela',76,'7e2143 f3cc83 7e2143','lat','venezuela'],
      ['BOL','Bolivia',73,'158c51 f4f1e5 f4f1e5','lat','h dd263b ffd935 0f8a56']
    ],
    'North America': [
      ['CAN','Canada',79,'e71932 f8f5f1 e71932','en','canada'],
      ['USA','United States',81,'f4f7ff 162858 162858','en','usa'],
      ['MEX','Mexico',81,'047248 fce8dc fce8dc','lat','mexico'],
      ['JAM','Jamaica',74,'ffdf34 135b32 191c1c','en','jamaica'],
      ['CRC','Costa Rica',75,'d51932 fbf6f1 172b79','lat','costaRica'],
      ['PAN','Panama',75,'e52038 f7efea cb1945','lat','panama'],
      ['HON','Honduras',71,'f2f7ff 1c78bb 1c78bb','lat','honduras'],
      ['HAI','Haiti',71,'2248cb f64654 162d96','fr','h 1443b1 de3046']
    ],
    Africa: [
      ['GAB','Gabon',74,'ffce26 148754 164eac','central','h 139e59 ffd83a 1768b9'],
      ['MAR','Morocco',84,'d42030 108352 107049','ar','morocco'],
      ['GHA','Ghana',77,'faf4ed b51d30 f4f2ef','west','ghana'],
      ['NGA','Nigeria',81,'0a9950 e5f7ce edeef0','ng','v 079558 ffffff 079558'],
      ['SEN','Senegal',82,'f4f6ec 078f54 0f8052','west','senegal'],
      ['CMR','Cameroon',78,'058559 f7cd3a c51a34','central','cameroon'],
      ['CIV','Côte d’Ivoire',80,'ff7f24 126a3f fbf8ee','west','v ff8426 ffffff 15975c'],
      ['ALG','Algeria',79,'f6f7f5 088749 088749','ar','algeria'],
      ['TUN','Tunisia',77,'db2135 f9f4f0 f9f4f0','ar','tunisia'],
      ['EGY','Egypt',80,'da1335 f6f3eb 151827','ar','egypt'],
      ['RSA','South Africa',76,'ffdc22 116549 146544','za','southAfrica'],
      ['COD','DR Congo',77,'1e94db fbe454 1c70bd','central','congo']
    ],
    Asia: [
      ['JPN','Japan',83,'163cb1 eafaff 101c5e','jp','japan'],
      ['KOR','South Korea',81,'de284a 141a2b 151a28','kr','korea'],
      ['IRN','Iran',78,'fffaff 159259 972034','ir','h 149752 ffffff da1b3e'],
      ['KSA','Saudi Arabia',75,'087847 f7f6ef f7f6ef','ar','saudi'],
      ['QAT','Qatar',73,'87214b fcf9f0 87214b','ar','qatar'],
      ['CHN','China',69,'db1c2c ffe425 e02131','cn','china'],
      ['IRQ','Iraq',74,'118250 f6f7ec f6f7ec','ar','h d71e35 ffffff 202125'],
      ['IND','India',66,'207ccf ff9a3d 1259a3','in','india']
    ],
    Oceania: [
      ['AUS','Australia',78,'ffd537 0c6347 0a6345','en','australia'],
      ['NZL','New Zealand',73,'f7f7f4 161b21 151b23','en','zealand']
    ]
  };

  // Pair given and family names independently. Underscores keep compound names together.
  const names = {
    en: [
      'Callum Flynn Eli Austin Ethan Kieran Isaac Owen Joel Zach Lewis Darren Xavier Logan Calvin Rowan Nate Jordan Tyler Reece Miles Anthony Connor Dorian Blair Troy Malcolm Aston Carter Kyle Tristan Archie Mason Kai Oliver Rory Emmett Warren Reid Aidan Finn',
      'Ashford Beckford Brooks Clayton Clarke Dawson Fenwick Foster Fraser Gallagher Greenley Harlow Hawkes Holden Hunt Irving Keating Kent Lake Lennox Lockwood Manning Miles Monroe Neal Oldham Pearce Quinn Ridley Riley Ross Royle Sawyer Sharpe Sinclair Spencer Sterling Sullivan Taylor Turner Walsh Westlake Whitney Wright Yardley Young O’Neill Campbell Hayes McRae Shaw Lawson'
    ],
    fr: [
      'Jules Malo Rayan Mélio Enzo Émile Noah Amaury Théo Maxence Loïc Raphaël Nino Mathis Sofiane Lucien Samy Johan Louis Gaël Marc Landry Noé Malik Corentin Idriss Dorian Nabil Léo Rémy',
      'Marchand Lemaitre Rivière Gauthier Bérard Pelletier Perron Blanc Fabre Faure Villiers Lenoir Renard Rousselet Desroches Caron Arnaud Dumas Gallois Delorme Meyer Lacombe Martel Clément Morel Bertrand Leroux Lavigne Brunel Lemaire Petit Dubois Michaud Girard Monnier Verne'
    ],
    es: [
      'Izan Damián Martín Ander Jordi Nico Álex Iker Enric Pablo Mateo Aitor Bruno Unai Miguel Álvaro Raúl Diego Iván Marcos Rubén Sergi Pau Rafa Luis Andrés Javier Ferran Mikel Eloy',
      'Marín Campos Requena Ibarra Alarcón Romero Soto Ortega Costa Lozano Varela Medina Prieto Velasco Solano Cabrera Cortés Rocha Navarro Flores Mena Pons Guerra Saura Ferrer Valdés Pardo Baeza Reyes Campos Herrero Coll Vidal Castell Bosque'
    ],
    lat: [
      'Santiago Raúl Mauro Lucas Maxi Tomás Mateo Elías Mateo Rodrigo Tadeo Diego Javier Julián Gael Leonardo Ismael Marco Nicolás Simón Valentín Emanuel Ignacio Kevin Manuel Damián Ángelo Emiliano Esteban Danilo Matías Juan Andrés Felipe Eduardo Sergio Darío Luciano',
      'Rosales Montejo Vargas Sandoval Soto Escobar Guerrero Vera Mora Arias Correa Oviedo Carvajal Beltrán Flores Díaz Acosta Orellana Bravo Zamora Salazar Avilés Duarte Arce Cabrera Vázquez Pizarro Ríos Núñez Aguilar Ochoa Aquino Paredes Nieto Jiménez Rocha Cuéllar Lucero Sosa Miranda Tapia Sánchez Ramírez Fuentes Meza Rojas Castro'
    ],
    pt: [
      'Cauã Ítalo Luan Gabriel Artur Davi Diogo Miguel João Leandro Caio Flávio Henrique Raul Thiago Otávio Yuri Rui Pedro Tiago Fábio Lúcio Jonas Filipe Júlio Daniel Luís Renan Téo Vítor Rafael',
      'Andrade Vale Neves Azevedo Camargo Campos Silva Reis Batista Dantas Moraes Lima Tavares Pinheiro Nunes Freire Silveira Lemos Pires Duarte Santos Vieira Costa Cruz Oliveira Rabelo Galvão Carvalho Rocha Lopes Mota Ferreira Melo Gomes Borges Barreto Soares'
    ],
    de: [
      'Jonas Lukas Finn Erik Andreas Lars Torben Nils Jan Moritz Niklas Elias Ben Anton Jannik Oskar Paul Felix Pascal Aaron Levin Tobias Mats Hendrik Leon Max David Jörn Fynn Florian',
      'Wagner Kaiser Beck Faber Schäfer Weiss Berger Vogel Arnold Richter Seidel Vogt Frank Horn Kuhn Engel Weber Stahl Adler Hoffmann Hartmann Keller Baum Koch Jung Klein Maier Böhm Wolff Neumann Brandt Baumann Pfeiffer Busch Werner Sommer'
    ],
    it: [
      'Edoardo Luca Nicola Davide Mario Vincenzo Lorenzo Marco Elio Mattia Andrea Roberto Matteo Valerio Paolo Dino Omar Simone Fabio Filippo Enzo Alessandro Emilio Francesco Aldo Dario Giulio Pietro Renato Giorgio',
      'Ferri Bianco Fontana Valenti Russo Mancini Seri Salvi Gentile Ricci Leone Vitale Caruso Bruno Marini Rinaldi Lombardi Grassi Bernardi Conte Gatti Rota Caputo Alberti Sartori Fabbri Rizzi Franchi Neri Bassi Villa Bruni Ferro Valentini Martino Mazza'
    ],
    nl: [
      'Daan Sven Lars Bram Rens Wout Jonas Luuk Teun Thijs Levi Sem Bas Jelle Mathias Milan Jules Loïc Arne Max Stijn Tijn Jasper Mats Davy Jens Rayan Quentin Tobias',
      'van_Daalen van_Dalen de_Wilde de_Boer de_Koning Driessen van_Veen Bakker Visser Prins Post Peeters Van_Hoof Vermeulen Maes de_Vries Willems Aerts Segers Jacobs Claes Janssens Smit Martens Vos van_Loon Kuipers Wouters van_Rijn Verbeek'
    ],
    nord: [
      'Emil Isak Elias Hugo Magnus Björn Jens Noah Lukas Oscar Victor Karl Jon Axel Kasper Oskar Mikkel Andreas Frederik Henrik Martin Anton Sigurd Jakob Kristian Samuel Johan Nils Erik Harald',
      'Holm Lund Lind Berg Dahl Nygaard Haugen Andersen Nilsson Pedersen Nielsen Svensson Eriksson Solberg Larsson Madsen Olesen Lindberg Olsen Larsen Lundström Sund Hansen Jensen Falk Sörensen Johansson Eide Dahlberg Strand'
    ],
    pl: [
      'Marek Piotr Antoni Kamil Paweł Michał Łukasz Jakub Tomasz Adam Mateusz Damian Szymon Bartosz Dawid Karol Kacper Filip Igor Artur Hubert Krzysztof Wiktor Rafał',
      'Wrona Wilk Kowal Bąk Lis Zieliński Mazur Woźniak Adamski Jankowski Lewicki Grabowski Krawczyk Sokołowski Kozioł Król Pawlak Dudek Michalski Sikora Walczak Ostrowski Malinowski Sawicki Kubiak'
    ],
    balkan: [
      'Marko Nikola Stefan Ivan Petar Luka Dušan Milan Ivan Mateo Dario Ante Matija Andrija Filip Toni Mario Josip Goran Boris Nenad Aleksandar Bruno Đorđe Zoran Andrej',
      'Horvat Ilić Jović Kovačić Popović Vuković Janković Babić Kralj Marković Radić Petrić Pavlović Lukić Kovač Knez Petrović Mitrović Marić Novak Kostić Milić Tomić Đurić Ristić Savić Perić'
    ],
    hu: [
      'Máté Levente Márk Dávid Ádám Gábor Dániel András Kristóf István Zoltán Balázs Gergő Ákos Ferenc Benedek Péter Bence Tamás László Viktor Richárd Bálint Zsolt',
      'Király Tóth Horváth Varga Nagy Kiss Szabó Kovács Farkas Balogh Molnár Fodor Pál Bíró Vass Simon Magyar Németh Lukács Kelemen Fehér Szűcs Orosz Sipos Lengyel Orbán'
    ],
    tr: [
      'Emre Emir Kerem Yusuf Mert Arda Ali Burak Berk Salih Enes Deniz Barış Eren Ozan Can Furkan Hakan Onur Murat Ahmet Alper Aras Uğur Yiğit',
      'Ekinci Özkan Yavuz Can Çelik Çetin Uçar Çınar Yıldız Arslan Demir Aslan Özdemir Aydın Erdal Şahin Öztürk Yıldırım Doğan Şen Kaplan Polat Kaya Kılıç Turan Avcı'
    ],
    cz: [
      'Jan Filip Michal Tomáš Jakub Marek Pavel Josef Martin Adam Matěj Ondřej Václav Viktor Vladimír Petr Lukáš Šimon Dominik David Karel Vojtěch Daniel Aleš',
      'Novák Novotný Dvořák Urban Svoboda Hájek Horák Černý Procházka Kučera Král Kadlec Bartoš Šimek Němec Malý Veselý Konečný Krejčí Pokorný Marek Blažek Bílek Beneš Mach'
    ],
    ua: [
      'Taras Andriy Oleh Maksym Artem Danylo Bohdan Nazar Mykola Viktor Pavlo Yuriy Roman Serhiy Denys Vladyslav Petro Ivan Dmytro Oleksiy Andrii Kyrylo Ihor Mykhailo',
      'Polishchuk Dovhan Kovalenko Savchuk Ivanenko Pavlenko Boyko Melnyk Koval Tkachenko Bondar Moroz Marchenko Hrytsenko Lysenko Bondarenko Honcharenko Danylchuk Semeniuk Rudenko Klymenko Kravets Shevchuk Yaremchuk Romaniuk'
    ],
    central: [
      'Armel Bélyse Cédric Fabrice Davy Karl Romaric Hervé Loïc Claude André Patrick Yann Elvis Noé Jean-Marc Prince Nathan Willy Junior Jean-Luc Serge Axel Aurélien Christian Alain Michel Jordan Joël Didier',
      'Mintsa Ndong Bouanga Nguema Bibang Mba Ndongala Owono Obiang Mbala Mbemba Mbaye Mboumba Ekomié Mayombo Mavoungou Nzé Ngoma Angoué Nguimbi Mbarga Etoundi Ntumba Ngono Mouélé Ondo Essono Mpolo Ndjock Mvondo Ngozo Moussavou Lemba'
    ],
    west: [
      'Koffi Adama Cheikh Kwesi Moussa Idrissa Issa Pape Yao Sékou Kwaku Nabil Aliou Amadou Kouamé Jonathan Wilfried Kofi Ibrahim Babacar Mamadou Amara Kalil Malick Youssouf Jacob Abdul Haroun Ismaël Kwame',
      'Seck Diop Sow Barry Diallo Adjei Traoré Ndiaye Mensah Ba Kouassi Kourouma Doumbia Asare Koné Ndao Bamba Gomis Diouf Owusu Amankwah Coulibaly Ouattara Dabo Sané Sarr Gyan Soro Akoto Amani Tetteh Cissé'
    ],
    ng: [
      'Chibuike Samuel Chidi Chukwuemeka Femi Ifeanyi Emmanuel Victor Uche Ahmed Chinedu Tunde Moses Ike Kenneth Kayode Kunle Abdul Ebuka David Anthony Olamide Paul Daniel',
      'Ojo Balogun Okoro Yusuf Musa Okafor Nwosu Adebayo Chukwu Adeyemi Aliyu Eze Ibrahim Okeke Olatunji Nwachukwu Onuoha Okechukwu Nnamdi Nwankwo Oladipo Adewale Oyekan Osuji Okonkwo'
    ],
    za: [
      'Thabo Sipho Siyanda Mandla Sibusiso Thabiso Lunga Themba Bongani Katlego Kagiso Thando Kabelo Neo Thuli Lwazi Bheki Tumelo Sandile Khaya Dylan Ryan Elton Lihle Jaden',
      'Moyo Mahlangu Mokoena Ndlovu Nxumalo Maseko Zwane Dube Pillay Khumalo Maduna Botha Dlamini Naidoo Jacobs Zulu Molefe Nkosi Vilakazi Sithole Mthembu Shabalala Radebe Ngubane Dladla Du_Plessis'
    ],
    ar: [
      'Sami Saïd Karim Walid Nasser Youssef Omar Yassine Amine Hicham Mehdi Adil Badr Issam Ziad Ayman Fares Hamza Rashid Tariq Mohamed Faris Yassin Khalid Hassan Farid Ahmed Anas Nabil Hadi Imran Ali Fahd Yahya Nadir Bilal Amir Musa',
      'Mansouri Hamdi Nasser Al_Salem Azizi Bennani Hamed Khalil Haddad Saadi Amin Mahmoud Hussein Amrani Azzam Najjar Ben_Ali Al_Masri Ouali Cherif Bahri Farouk Karim Zaki Madani Rahimi Kadri Idrissi Bensaïd Mokhtar Habib Adel Hassan Najdi Al_Khaldi Belkacem Abbas Hadi Salem Al_Mansour'
    ],
    jp: [
      'Takumi Ryota Kazuki Ren Shun Haru Yuki Kaito Jun Aoi Riku Toma Hiroto Daichi Sota Ryo Koji Akira Taiga Yuto Yuma Keita Shin Haruki Shota Minato',
      'Ueda Endo Saito Yamada Sato Kato Tanaka Kobayashi Nakamura Yoshida Suzuki Kimura Takahashi Inoue Abe Hashimoto Mori Hayashi Maeda Shimizu Aoki Morioka Ishida Ito Watanabe Ikeda Kawano Takeda Miyazaki'
    ],
    kr: [
      'Min-jae Hyun-woo Ji-hoon Jun-seo Seung-ho Dong-hyun Jae-hyun Tae-yang Jin-woo Jun-ho Sang-min Woo-jin Ju-won Min-ho Han-sol Joon-woo Hyeon-jun Ji-han Soo-hyun Si-woo Seong-jin Ye-jun Ha-joon In-ho Joon-hyuk',
      'Jeon Kang Shin Yoo Hwang Kim Park Jang Jeong Lee Lim Choi Son Kwon Han Cho Nam Cha Song Hong Seo Jung Yang Bae Ko Yoon Oh Ahn Joo'
    ],
    cn: [
      'Wei Jie Hao Jun Lei Tao Long Peng Ming Tian Bo Jian Rui Kai Feng Yu Yang Liang Hong Yi Chen Xin Cheng Yan',
      'Zhao Zhang Li Wang Liu Chen Lin Xu Wu Yang He Gao Huang Zhou Hu Ma Zhu Chen Feng Luo Guo Zheng Tang Sun Deng Xu Pan Shen Cao'
    ],
    ir: [
      'Amir Alireza Milad Arman Arash Mehran Bahram Behnam Peyman Sina Farhad Shahin Reza Saman Mehrdad Omid Ali Babak Hamed Ehsan Hamid Mehdi Farshad Dariush Vahid',
      'Rahimi Shirazi Karimi Abbasi Ahmadi Hosseini Zarei Ebrahimi Jafari Sadeghi Azadi Nejati Mansouri Moradi Maleki Mohammadi Rezaei Bahrami Soleimani Hashemi Amiri Akbari Ghasemi Vaziri Farhadi Yavari'
    ],
    in: [
      'Rohan Arjun Ayan Kiran Rishi Suresh Manoj Rohit Aditya Raj Akash Vivek Ishaan Harsh Varun Sanjay Ishan Ravi Sandeep Arav Nikhil Nitin Pranav Kabir',
      'Das Singh Kaur Roy Basu Mehta Pillai Chopra Nair Gill Sharma Kumar Gupta Chauhan Joshi Kapoor Verma Patel Shah Rai Reddy Jain Biswas Bose Khan Sen Fernandes'
    ]
  };

  const positions = 'GK LB CB CB RB CM CDM CAM LW ST RW GK LB CB CB RB LM CM CDM RM LW ST RW'.split(' ');
  const shirts = [1,2,4,5,3,6,8,10,7,9,11,12,13,14,15,16,17,18,19,20,21,22,23];
  const complexion = ['#f3c59b','#e1a474','#d5926a','#bd7950','#955838','#764331','#59301e'];
  const hair = ['#191518','#261710','#100f0f','#40281e','#754a2b','#bb8c53','#59331e','#252126'];
  const palettes = {
    en:'00112223456', fr:'00112233456', pt:'1122334455', lat:'1122333445', es:'01122333', it:'0112233',
    ar:'12233344', ng:'34555666', west:'34455566', central:'44555666', za:'23445566', jp:'11223', kr:'01123',
    cn:'11223', tr:'112233', ir:'122334', in:'2334445'
  };
  const localMix = {CAN:['en','fr'],USA:['en','lat'],BEL:['nl','fr'],SUI:['de','fr','it']};
  const imports = ['pt','fr','en','es','lat','nl','it','de','ar','west','ng','central','jp','kr','pl','balkan','nord'];
  const banks = Object.fromEntries(Object.entries(names).map(([key, parts]) => [key, parts.map(s => s.split(' '))]));

  // Each fixture sees the same squads. No match RNG or player data service is required.
  const taken = new Set();
  function squad(id, rating, country, club) {
    let seed = 5381;
    for (const c of id) seed = Math.imul(seed, 33) ^ c.charCodeAt(0);
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
    const pick = list => list[Math.floor(random() * list.length)];
    const surnames = new Set();
    return positions.map((position, i) => {
      const locale = club && random() < .44 ? pick(imports) : pick(localMix[country.code] ?? [country.bank]);
      const [given, family] = banks[locale];
      let name, surname;
      for (let attempt = 0; attempt < 400; attempt++) {
        surname = pick(family);
        name = (pick(given) + ' ' + surname).replaceAll('_', ' ');
        if (!taken.has(name) && (!surnames.has(surname) || attempt >= 150)) break;
      }
      taken.add(name);
      surnames.add(surname);
      const skin = complexion[pick(palettes[locale] || '0001122234')];
      const overall = rating + Math.floor(random()*9) - (i < 11 ? 4 : 8);
      const hairstyle = pick(random() < .76 ? hair.slice(0,4) : hair);
      return {name, number:shirts[i], skin, rating:overall, hair:hairstyle,
        ...F.playerProfile(position,overall,seed)};
    });
  }

  function team(id, code, name, kind, region, rating, colors, emblem, country, realClub = false) {
    const [primary,secondary,shorts] = colors.split(' ').map(hex => '#' + hex);
    return {
      id, code, name, kind, region, rating, primary, secondary, shorts, emblem, realClub,
      squad: squad(id, rating, country, kind === 'club')
    };
  }
  const countries = new Map();
  const national = [];
  for (const [region, rows] of Object.entries(nations)) {
    for (const [code, name, rating, colors, bank, emblem] of rows) {
      const country = {code, name, bank};
      countries.set(code, country);
      national.push(team(code.toLowerCase(), code, name, 'country', region, rating, colors, emblem, country));
    }
  }
  function clubTeams(rows, realClub) {
    return rows.map(([code, countryCode, rating, colors, emblem, name]) => {
      const country = countries.get(countryCode);
      const id = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replaceAll(' ', '-');
      return team(id, code, name, 'club', country.name, rating, colors, emblem, country, realClub);
    });
  }
  const teams = [...clubTeams(originals, false), ...clubTeams(namedClubs, true), ...national];

  function contrast(a,b) {
    const channel = (c,i) => parseInt(c.slice(i,i+2), 16);
    const dr = channel(a,1)-channel(b,1), dg = channel(a,3)-channel(b,3), db = channel(a,5)-channel(b,5);
    return Math.sqrt(.86*dr*dr + 1.4*dg*dg + .74*db*db);
  }
  function kits(home,away) {
    const strip = ({primary,secondary,shorts}) => ({primary,secondary,shorts});
    const a = strip(home), b = strip(away);
    // Prefer the visiting team's own change colour before a neutral alternate.
    if (contrast(a.primary, b.primary) < 170) {
      const dark = '#131629', light = '#fafbff';
      const alternate = contrast(a.primary,light) > contrast(a.primary,dark) ? light : dark;
      const choice = contrast(a.primary,b.secondary) >= 170 && contrast(b.primary,b.secondary) >= 115
        ? b.secondary : alternate;
      b.secondary = b.primary;
      b.primary = choice;
      b.shorts = contrast(a.shorts, b.shorts) < 110 ? choice : b.shorts;
    }
    return [a,b];
  }

  // Vector badges. The same geometry works for a picker row or a full match card.
  const white = '#ffffff', ink = '#11192d', gold = '#ffda3c', red = '#d91d3d', green = '#008b55', blue = '#163f94';
  const path = (d, fill) => '<path d="'+d+'" fill="'+fill+'"/>';
  const circle = (x,y,r,fill) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>';
  const star = (x,y,r,color) => '<g transform="translate('+x+' '+y+') scale('+(r/10)+')">' +
    path('M0-10 2.5-3.5 9.5-3 4 1.8 6 8.4 0 4.4-6 8.4-4 1.8-9.5-3-2.5-3.5Z',color)+'</g>';

  const marks = {
    fire: 'M49 77C27 69 23 57 34 37Q34 48 40 51Q36 36 55 22Q52 35 63 47Q67 43 67 37Q82 67 54 77Q66 62 51 51Q51 58 44 61Q41 70 49 77Z',
    orbit: 'M29 48a21 21 0 1 1 42 0a21 21 0 1 1-42 0M35 48a15 15 0 1 0 30 0a15 15 0 1 0-30 0M19 61Q18 45 78 30Q88 39 64 51L67 43Q75 39 74 35Q45 44 26 57Q30 59 43 54L52 58Q27 68 19 61Z',
    wheel: 'M46 23h8l2 6 7 3 6-2 5 6-4 6 2 7 5 4-3 8h-7l-5 5-1 7-8 2-5-6-7-1-6 3-6-6 3-7-3-6-6-3 1-8 7-2 4-6v-7l8-2 4 4ZM35 49a15 15 0 1 0 30 0a15 15 0 1 0-30 0M43 49a7 7 0 1 0 14 0a7 7 0 1 0-14 0',
    forge: 'M24 35H76Q75 48 62 48H56V55L67 61V67H33V61L44 55V48H38Q25 48 24 35ZM42 27H56V31H42Z',
    spire: 'M32 67V39L41 35V67ZM45 67V31L50 21L55 31V67ZM59 67V35L68 39V67Z',
    wave: 'M22 52C42 54 41 20 72 33Q54 34 53 51Q62 42 77 52Q70 69 50 65Q23 57 32 70Q21 67 22 52Z',
    wind: 'M19 33H73L66 42H28ZM29 46H78L69 55H38ZM39 59H65L49 73Z',
    star: 'M50 21 57 40 78 41 62 54 67 74 50 62 33 74 38 54 22 41 43 40Z',
    kite: 'M50 22 75 45 50 77 25 45ZM50 32 36 45 50 63 64 45Z',
    globe: 'M25 49A25 25 0 1 0 75 49A25 25 0 1 0 25 49M29 47Q31 32 43 30Q36 38 36 47ZM45 30H55Q60 38 60 47H40Q40 39 45 30ZM57 30Q69 32 71 47H64Q64 38 57 30ZM29 51H36Q36 60 43 68Q31 66 29 51ZM40 51H60Q60 60 55 68H45Q40 60 40 51ZM64 51H71Q69 66 57 68Q64 60 64 51Z',
    bolt: 'M47 24H71L53 44H70L35 78 46 55H29Z',
    crown: 'M22 36 39 46 50 26 61 46 78 36 70 60H30ZM31 64H69V70H31Z',
    sun: 'M50 20 57 32 70 29 67 42 79 49 67 56 70 69 57 66 50 78 43 66 30 69 33 56 21 49 33 42 30 29 43 32ZM37 49a13 13 0 1 0 26 0a13 13 0 1 0-26 0',
    peak: 'M19 64 37 34 42 42 53 23 81 64ZM43 52 53 44 63 52 53 34Z',
    tree: 'M41 71 45 54 37 46 24 48 22 43 29 36 31 30 43 29 50 23 58 29 69 29 78 42 73 47 64 45 55 54 60 71Z'
  };
  // Badge clipping paths are unique when the same club appears in multiple places.
  let instance = 0;
  const shield = 'M5 12L50 3L95 12V53Q95 87 50 109Q5 87 5 53Z';
  function badge(team) {
    const id='fl-badge-'+(++instance);
    const club=team.kind==='club';
    const accent = contrast(team.primary,team.secondary) > 160 ? team.secondary : white;
    const emblem = club
      ? path(shield, team.primary)+
        '<g opacity=".18">'+path('M93 0H120L25 114H-2ZM132 0H150L56 114H38Z',ink)+'</g>'+
        '<g fill-rule="evenodd">'+path(marks[team.emblem],accent)+'</g>'
      : flag(team.emblem);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 112" aria-hidden="true">'+
      '<defs><clipPath id="'+id+'"><path d="'+shield+'"/></clipPath></defs>'+
      '<g clip-path="url(#'+id+')">'+emblem+
      '<path d="M0 70Q50 83 100 70V113H0Z" fill="'+ink+'"/>'+
      '<path d="M0 70Q50 83 100 70" stroke="#fff" stroke-opacity=".5" stroke-width="1.5" fill="none"/>'+
      '<text x="50" y="92" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="900" letter-spacing="1" fill="#fff">'+team.code+'</text>'+
      '<path d="M0 0H50V112H0Z" fill="#fff" opacity=".065"/></g>'+
      '<path d="'+shield+'" fill="none" stroke="'+ink+'" stroke-width="5"/>'+
      '<path d="'+shield+'" fill="none" stroke="#e8f3ff" stroke-width="2.2"/></svg>';
  }

  // The flag field occupies the top 76 units. Each symbol is simplified for small sizes.
  function flag(spec) {
    const [kind,...colors] = spec.split(' ');
    const solid = color => path('M0 0H100V80H0Z',color);
    const stripes = (direction,...fills) => fills.map((color,i) => {
      const step = (direction === 'v' ? 100 : 80)/fills.length;
      return direction === 'v'
        ? path('M'+(step*i)+' 0h'+(step+1)+'V80H'+(step*i)+'Z',color)
        : path('M0 '+(step*i)+'H100v'+(step+1)+'H0Z',color);
    }).join('');
    const cross = (color,w=13,x=50) =>
      path('M'+(x-w/2)+' 0h'+w+'V80h-'+w+'ZM0 '+(40-w/2)+'H100v'+w+'H0Z',color);
    const saltire = color => path('M0 0L100 80M100 0L0 80',color)
      .replace('/>', ' stroke="'+color+'" stroke-width="12"/>');
    const crescent = (x,y,r,color,background) => circle(x,y,r,color)+circle(x+r*.31,y,r*.79,background);
    const sky = '#6bc9f5';
    switch(kind) {
      case 'v':
      case 'h': return stripes(kind,...colors.map(c=>'#'+c));
      case 'cross': return solid('#'+colors[0])+cross('#'+colors[1]);
      case 'saltire': return solid('#'+colors[0])+saltire('#'+colors[1]);
      case 'spain': return solid(red)+path('M0 23H100V58H0Z',gold)+path('M27 33H39V45L33 49 27 45Z',red);
      case 'portugal': return solid(red)+path('M0 0H40V80H0Z',green)+circle(40,41,14,gold)+path('M31 32H49V44L40 52 31 44Z',white)+circle(40,40,5,blue);
      case 'wales': return stripes('h',white,green)+path('M23 35 32 24 29 19 46 26 39 31 43 39 54 35 49 21 70 33 63 39 72 44 79 33 78 49 65 52 69 61H57L60 55 49 50 40 59 28 57 34 52 34 34Z',red);
      case 'norway': return solid(red)+cross(white,19,40)+cross(blue,10,40);
      case 'iceland': return solid(blue)+cross(white,19,40)+cross(red,10,40);
      case 'croatia': return stripes('h',red,white,blue)+
        Array.from({length:25},(_,i)=>path('M'+(35+i%5*6)+' '+(25+Math.floor(i/5)*6)+'h6v6h-6Z',i%2?white:red)).join('');
      case 'swiss': return solid(red)+path('M43 18H57V33H72V47H57V62H43V47H28V33H43Z',white);
      case 'turkey': return solid(red)+crescent(42,41,20,white,red)+star(64,41,10,white);
      case 'czechia': return stripes('h',white,red)+path('M0 0 52 40 0 80Z',blue);
      case 'argentina': return stripes('h',sky,white,sky)+circle(50,40,8,'#faaa1d');
      case 'brazil': return solid('#05985b')+path('M10 40 50 12 90 40 50 68Z',gold)+circle(50,40,16,blue)+path('M34 37Q51 35 64 44L63 47Q50 38 34 40Z',white);
      case 'uruguay': return stripes('h',white,blue,white,blue,white,blue,white,blue,white)+path('M0 0H45V45H0Z',white)+circle(26,25,10,gold);
      case 'colombia': return stripes('h',gold,gold,blue,red);
      case 'ecuador': return stripes('h',gold,gold,blue,red)+circle(50,40,10,'#82502d')+circle(50,40,7,sky);
      case 'chile': return stripes('h',white,red)+path('M0 0H42V40H0Z',blue)+star(24,24,10,white);
      case 'venezuela': return stripes('h',gold,blue,red)+Array.from({length:8},(_,i)=>star(22+i*8,35+.8*(i-3.5)**2,3.4,white)).join('');
      case 'canada': return solid(white)+path('M0 0H22V76H0ZM78 0H100V76H78Z',red)+
        path('M50 13 55 25 61 23 58 38 66 30 68 35 76 33 73 42 76 45 61 54 63 60 52 58 52 69H48V58L37 60 39 54 24 45 27 42 24 33 32 35 34 30 42 38 39 23 45 25Z',red);
      case 'usa': return stripes('h',...Array.from({length:13},(_,i)=>i%2?white:red))+
        path('M0 0H51V43H0Z',blue)+Array.from({length:12},(_,i)=>star(13+i%4*11,15+Math.floor(i/4)*10,3.3,white)).join('');
      case 'mexico': return stripes('v','#087354',white,red)+circle(50,41,10,'#9a6e3d')+path('M37 43Q50 57 63 43Q50 64 37 43Z',green);
      case 'jamaica': return solid(green)+path('M0 0 50 40 0 80ZM100 0 50 40 100 80Z',ink)+saltire(gold);
      case 'costaRica': return stripes('h',blue,white,red,red,white,blue);
      case 'panama': return solid(white)+path('M0 40H50V80H0Z',blue)+path('M50 0H100V40H50Z',red)+star(27,24,11,blue)+star(72,57,11,red);
      case 'honduras': return stripes('h',sky,white,sky)+[[33,34],[67,34],[50,40],[33,46],[67,46]].map(([x,y])=>star(x,y,5,'#138ecd')).join('');
      case 'morocco': return solid('#ca2344')+'<path d="M50 17 64 60 27 33H73L36 60Z" stroke="#006137" stroke-width="4.4" fill="none"/>';
      case 'ghana': return stripes('h',red,gold,green)+star(50,41,14,ink);
      case 'senegal': return stripes('v',green,gold,red)+star(50,41,14,green);
      case 'cameroon': return stripes('v',green,red,gold)+star(50,41,14,gold);
      case 'algeria': return stripes('v',green,white)+path('M64 24A21 21 0 1 0 64 58A17 17 0 1 1 64 24Z',red)+star(59,41,12,red);
      case 'tunisia': return solid(red)+circle(50,40,22,white)+crescent(47,40,15,red,white)+star(55,40,9,red);
      case 'egypt': return stripes('h',red,white,ink)+path('M39 33H61V49L54 44 50 52 46 44 39 49Z','#b08d31');
      case 'southAfrica': return stripes('h',red,blue)+path('M0 0 53 29H100V51H53L0 80Z',white)+path('M0 3 50 33H100V47H50L0 77Z',green)+path('M0 14 40 40 0 66Z',gold)+path('M0 20 32 40 0 60Z',ink);
      case 'congo': return solid('#1294de')+path('M0 66 88 0H100V14L12 80H0Z',gold)+path('M0 71 95 0H100V9L5 80H0Z',red)+star(27,25,12,gold);
      case 'japan': return solid(white)+circle(50,40,20,'#c8163e');
      case 'korea': return solid(white)+circle(50,40,17,blue)+path('M33 40A17 17 0 0 1 67 40A8.5 8.5 0 1 1 50 40A8.5 8.5 0 1 0 33 40Z',red)+
        '<path d="M17 29 28 16M22 32 33 19M17 51 28 64M22 48 33 61M83 29 72 16M78 32 67 19M83 51 72 64M78 48 67 61" stroke="'+ink+'" stroke-width="3.4"/>';
      case 'saudi': return solid('#04764c')+path('M20 48H79V53H74V57H68V53H24ZM27 42V29H31V38H34V23H38V42ZM41 31H45V38H50V25H54V42H41ZM57 42V23H61V42ZM64 42V29H68V38H71V23H75V42Z',white);
      case 'qatar': return solid('#8d1846')+path('M0 0H28'+('l10 5-10 5'.repeat(8))+'H0Z',white);
      case 'china': return solid('#e82b29')+star(29,31,14,gold)+[[47,14],[55,22],[55,33],[48,42]].map(([x,y])=>star(x,y,4,gold)).join('');
      case 'india': return stripes('h','#fa963d',white,green)+circle(50,40,11,blue)+circle(50,40,9,white)+star(50,40,9,blue);
      case 'australia':
      case 'zealand': return solid('#162e77')+path('M4 10 47 38V32L4 4ZM4 30 47 5V12L4 37Z',white)+
        path('M21 4H29V38H21ZM3 19H47V27H3Z',white)+path('M23 4H27V38H23ZM3 21H47V25H3Z',red)+
        (kind==='australia'?star(29,56,11,white):'')+[[57,36],[71,22],[81,44],[64,60]].map(([x,y])=>star(x,y,6,white)+(kind==='zealand'?star(x,y,4,red):'')).join('');
      default: throw new Error('Unknown national badge: '+kind);
    }
  }

  Object.assign(F,{teams,kits,badge});
})();
