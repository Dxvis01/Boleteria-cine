const mongoose = require('mongoose');
const Pelicula = require('./models/Pelicula');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/boleteria-peliculas';

// Cartelera actual de Cine Colombia - consultada el 27 de noviembre de 2026
// Fuente: https://www.cinecolombia.com/ (titulo, sinopsis, duracion, director y genero reales)
const peliculas = [
  {
    titulo: 'Los Juegos del Hambre: Amanecer en la Cosecha',
    director: 'Francis Lawrence',
    genero: 'Acción, Fantasía',
    duracion: 158,
    imagen: '/img/posters/the-hunger-games-sunrise-on-the-reaping.jpg',
    sinopsis: 'Ambientada 24 años antes de la saga de Katniss, un joven Haymitch Abernathy es seleccionado para competir en los 50.º Juegos del Hambre, también conocidos como el Segundo Vasallaje de los Veinticinco, que se celebra cada 25 años con una modificación especial en las reglas. Para este Vasallaje, cada distrito de Panem debe enviar el doble de tributos al Capitolio, quienes lucharán hasta la muerte en los Juegos del Hambre.',
    precio: 14000
  },
  {
    titulo: 'Avengers: Doomsday',
    director: 'Anthony Russo',
    genero: 'Acción, Fantasía',
    duracion: 151,
    imagen: '/img/posters/avengers-doomsday.jpg',
    sinopsis: 'Queridos héroes de tres universos distintos se verán en un mortal curso de colisión y enfrentarán una amenaza existencial como ninguna que hayan enfrentado antes.',
    precio: 14000
  },
  {
    titulo: 'Dune: Parte 3',
    director: 'Denis Villeneuve',
    genero: 'Acción, Ciencia Ficción',
    duracion: 166,
    imagen: '/img/posters/dune-part-three.jpg',
    sinopsis: 'Diecisiete años después de su ascenso al trono, Paul Atreides reina como el Mesías desde Arrakis mientras la yihad librada en su nombre ha segado miles de millones de vidas. Atormentado por visiones de una extinción inevitable, debe enfrentar una conspiración mortal orquestada por las Bene Gesserit, los Tleilaxu y la Cofradía Espacial. El Camino Dorado exige ahora un sacrificio final: su humanidad o el caos absoluto.',
    precio: 14000
  },
  {
    titulo: 'Hechizo: Bienvenidos a Hexe',
    director: 'Fawn Veerasunthorn',
    genero: 'Animación, Aventura',
    duracion: 109,
    imagen: '/img/posters/hexed.png',
    sinopsis: 'Billie, una adolescente impulsiva y poco convencional, desata accidentalmente unos poderes mágicos secretos y sale disparada de los suburbios hacia un reino mágico llamado Hexe, donde la reciben Ms. Quill y Elias Quire. A medida que se desarrolla el viaje de Billie, descubre misterios familiares que podrían cambiar para siempre el mundo mágico de las brujas.',
    precio: 12000
  },
  {
    titulo: 'La Nueva Focker',
    director: 'John Hamburg',
    genero: 'Comedia',
    duracion: 105,
    imagen: '/img/posters/focker-in-law.jpg',
    sinopsis: 'El ícono de la comedia Ben Stiller y Robert De Niro se reúnen nuevamente, acompañados por Ariana Grande, en un nuevo capítulo de la exitosa franquicia La Familia de mi Novia.',
    precio: 12000
  },
  {
    titulo: 'Ebenezer',
    director: 'Ti West',
    genero: 'Fantasía',
    duracion: 115,
    imagen: '/img/posters/ebenezer.jpg',
    sinopsis: 'Una emocionante historia de fantasmas ambientada en el Londres de Dickens, que sigue el viaje sobrenatural de un hombre para enfrentarse a su pasado, presente y futuro mientras lucha por una segunda oportunidad de redención.',
    precio: 11000
  },
  {
    titulo: 'Las Nuevas Desventuras de Cliff Booth',
    director: 'David Fincher',
    genero: 'Acción, Crimen',
    duracion: 142,
    imagen: '/img/posters/the-further-mis-adventures-of-cliff-booth.png',
    sinopsis: 'Asesinatos, chantaje, robos, extorsión... otro verano más en el Hollywood de 1977. Han pasado ocho años desde que Cliff Booth (Brad Pitt) se enfrentara a la familia Manson. En Hollywood siempre surgen problemas que solo puede resolver alguien con los talentos excepcionales, y a veces de dudosa legalidad, de Cliff Booth.',
    precio: 13000
  },
  {
    titulo: 'Ramayana',
    director: 'Nitesh Tiwari',
    genero: 'Acción, Aventura',
    duracion: 168,
    imagen: '/img/posters/ramayana-rise-of-a-legend.jpg',
    sinopsis: 'Una antigua epopeya narra la historia de un joven príncipe y una princesa cuyo matrimonio y posterior exilio marcan el inicio de un viaje legendario. Su historia de amor, deber y destino sienta las bases para los grandes desafíos que deberán enfrentar.',
    precio: 13000
  },
  {
    titulo: 'Minotauro',
    director: 'Andrey Zviaguintsev',
    genero: 'Drama',
    duracion: 140,
    imagen: '/img/posters/minotaur.png',
    sinopsis: 'En la Rusia de 2022, Gleb, un exitoso empresario, vive junto a su esposa y su hijo en una pequeña ciudad de provincia. Mientras la guerra y las crecientes presiones sobre su empresa desestabilizan su vida, descubre que su esposa le es infiel. Atrapado entre las exigencias del poder y el derrumbe de su mundo íntimo, Gleb se encamina hacia una espiral de violencia que hará emerger al monstruo que lleva dentro.',
    precio: 12000
  },
  {
    titulo: 'El Bulo',
    director: 'Felipe Cano',
    genero: 'Suspenso',
    duracion: 89,
    imagen: '/img/posters/el-bulo.jpg',
    sinopsis: 'La noche que eligieron para separarse, la ciudad estalla. Obligados a seguir juntos mientras afuera todo arde, una pareja descubre que los secretos que se ocultaban son más peligrosos que las calles. Un thriller que no suelta hasta el último minuto.',
    precio: 11000
  },
  {
    titulo: 'La Gallina Hen',
    director: 'György Pálfi',
    genero: 'Drama',
    duracion: 96,
    imagen: '/img/posters/hen.jpg',
    sinopsis: 'Narrada desde la perspectiva de una gallina, la historia transcurre en un deteriorado restaurante costero de Grecia. Mientras protege sus huevos y lucha por la supervivencia, el ave se convierte en testigo de los conflictos, tragedias, relaciones y secretos de las personas que la rodean.',
    precio: 11000
  },
  {
    titulo: 'Babystar',
    director: 'Joscha Bongard',
    genero: 'Drama',
    duracion: 98,
    imagen: '/img/posters/babystar.jpg',
    sinopsis: 'Luca, una adolescente criada frente a las cámaras de una popular familia de vloggers, comienza a cuestionar la vida que sus padres han construido alrededor de su imagen. Descubre que ha sido tanto la estrella como la víctima de un negocio familiar basado en la exposición constante de su intimidad.',
    precio: 11000
  },
  {
    titulo: 'La Perra',
    director: 'Dominga Sotomayor',
    genero: 'Drama',
    duracion: 112,
    imagen: '/img/posters/la-perra.jpg',
    sinopsis: 'Una mujer de mediana edad que vive sola en una isla chilena encuentra un cachorro abandonado, llamándolo Yuri, su nombre elegido para una hija que nunca tuvo. A través del vínculo con el perro, busca la curación de su pasado.',
    precio: 11000
  },
  {
    titulo: 'Calle Málaga',
    director: 'Maryam Touzani',
    genero: 'Comedia, Drama',
    duracion: 116,
    imagen: '/img/posters/calle-malaga.jpg',
    sinopsis: 'Una mujer mayor en Tánger lucha por conservar su hogar cuando su hija decide venderlo. En su empeño por mantener sus pertenencias y su vida allí, encuentra nuevas ilusiones y reencuentra el amor.',
    precio: 11000
  },
  {
    titulo: 'El Corazón de la Bestia',
    director: 'David Ayer',
    genero: 'Suspenso, Aventura',
    duracion: 101,
    imagen: '/img/posters/heart-of-the-beast.jpg',
    sinopsis: 'Tras un terrible accidente aéreo, el oficial de las Fuerzas Especiales James Belmont (Brad Pitt) y su perro de combate, Odín, quedan varados en lo profundo de la naturaleza salvaje de Alaska. Juntos se ven obligados a librar una brutal lucha por la supervivencia contra los elementos.',
    precio: 12000
  },
  {
    titulo: 'Yo Soy Rocky',
    director: 'Peter Farrelly',
    genero: 'Drama',
    duracion: 128,
    imagen: '/img/posters/i-play-rocky.jpg',
    sinopsis: 'Narra la vida de Sylvester Stallone, un actor desconocido que debe luchar por su oportunidad de interpretar el papel de su vida: Rocky Balboa.',
    precio: 11000
  },
  {
    titulo: 'El Gato con Sombrero',
    director: 'Alessandro Carloni',
    genero: 'Animación, Comedia',
    duracion: 91,
    imagen: '/img/posters/the-cat-in-the-hat.jpg',
    sinopsis: 'Un astuto gato lleva el caos y las travesuras al hogar de dos niños pequeños.',
    precio: 10000
  },
  {
    titulo: 'Cómo limpiar una casa en 10 pasos fáciles',
    director: 'Carolina Gonzalez Valencia',
    genero: 'Documental',
    duracion: 80,
    imagen: '/img/posters/como-limpiar-una-casa-en-10-pasos-faciles.jpg',
    sinopsis: 'En 1998, Beatriz dejó Colombia y a sus dos hijos para limpiar casas en Estados Unidos. Más de veinte años después, su hija Carolina, cineasta, le pregunta qué habría querido ser. Beatriz responde: escritora. Entre recuerdos familiares, humor y escenas imaginadas de fama literaria, madre e hija tienen las conversaciones que nunca habían tenido.',
    precio: 9000
  }
];

async function seed() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Conectado a MongoDB para seed');

    await Pelicula.deleteMany({});
    console.log('Peliculas anteriores eliminadas');

    await Pelicula.insertMany(peliculas);
    console.log(`${peliculas.length} peliculas insertadas correctamente (cartelera Cine Colombia 27-nov-2026)`);

    await mongoose.disconnect();
    console.log('Seed completado. Desconectado de MongoDB');
    process.exit(0);
  } catch (error) {
    console.error('Error en seed:', error);
    process.exit(1);
  }
}

seed();
