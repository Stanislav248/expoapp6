import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';

async function initDb(db) {
  await db.execAsync(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS genres (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      is_read INTEGER DEFAULT 0,
      genre_id INTEGER NOT NULL,
      FOREIGN KEY (genre_id) REFERENCES genres(id) ON DELETE CASCADE
    );
  `);
  for (const name of ['Фантастика', 'Детектив', 'Психологія', 'Програмування']) {
    await db.runAsync('INSERT OR IGNORE INTO genres (name) VALUES (?)', [name]);
  }
}

function Chip({ label, active, onPress }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={active && styles.white}>{label}</Text>
    </Pressable>
  );
}

function Button({ label, onPress, color = '#1d4ed8' }) {
  return (
    <Pressable onPress={onPress} style={[styles.button, { backgroundColor: color }]}>
      <Text style={styles.white}>{label}</Text>
    </Pressable>
  );
}

function Library() {
  const db = useSQLiteContext();
  const [genres, setGenres] = useState([]);
  const [books, setBooks] = useState([]);
  const [stats, setStats] = useState({ total: 0, done: 0 });
  const [filter, setFilter] = useState(null);
  const [genreId, setGenreId] = useState(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [newGenre, setNewGenre] = useState('');

  const load = useCallback(async () => {
    const query = `SELECT books.id, books.title, books.author, books.is_read, genres.name AS genre
      FROM books INNER JOIN genres ON books.genre_id = genres.id`;
    setGenres(await db.getAllAsync('SELECT * FROM genres ORDER BY id'));
    setBooks(
      filter === null
        ? await db.getAllAsync(`${query} ORDER BY books.id DESC`)
        : await db.getAllAsync(`${query} WHERE books.genre_id = ? ORDER BY books.id DESC`, [filter])
    );
    setStats(await db.getFirstAsync('SELECT COUNT(*) AS total, COALESCE(SUM(is_read), 0) AS done FROM books'));
  }, [db, filter]);

  useEffect(() => {
    load();
  }, [load]);

  const addBook = async () => {
    if (!title.trim() || !author.trim() || genreId === null) {
      alert('Введіть назву, автора та оберіть жанр');
      return;
    }
    await db.runAsync('INSERT INTO books (title, author, genre_id) VALUES (?, ?, ?)', [
      title.trim(),
      author.trim(),
      genreId,
    ]);
    setTitle('');
    setAuthor('');
    await load();
  };

  const addGenre = async () => {
    if (!newGenre.trim()) return;
    const result = await db.runAsync('INSERT OR IGNORE INTO genres (name) VALUES (?)', [newGenre.trim()]);
    if (result.changes === 0) alert('Такий жанр уже є');
    setNewGenre('');
    await load();
  };

  const toggleRead = async (book) => {
    await db.runAsync('UPDATE books SET is_read = ? WHERE id = ?', [book.is_read ? 0 : 1, book.id]);
    await load();
  };

  const deleteBook = async (id) => {
    await db.runAsync('DELETE FROM books WHERE id = ?', [id]);
    await load();
  };

  const header = (
    <View style={styles.gap}>
      <Text style={styles.heading}>Особиста бібліотека</Text>
      <Text>Прочитано: {stats.done} з {stats.total} книг</Text>

      <TextInput style={styles.input} placeholder="Назва книги" value={title} onChangeText={setTitle} />
      <TextInput style={styles.input} placeholder="Автор" value={author} onChangeText={setAuthor} />
      <View style={styles.row}>
        {genres.map((g) => (
          <Chip key={g.id} label={g.name} active={genreId === g.id} onPress={() => setGenreId(g.id)} />
        ))}
      </View>
      <Button label="Додати книгу" onPress={addBook} />

      <View style={styles.row}>
        <TextInput style={[styles.input, styles.flex]} placeholder="Новий жанр" value={newGenre} onChangeText={setNewGenre} />
        <Button label="+ Жанр" onPress={addGenre} />
      </View>

      <Text style={styles.bold}>Фільтр</Text>
      <View style={styles.row}>
        <Chip label="Усі" active={filter === null} onPress={() => setFilter(null)} />
        {genres.map((g) => (
          <Chip key={g.id} label={g.name} active={filter === g.id} onPress={() => setFilter(g.id)} />
        ))}
      </View>
    </View>
  );

  return (
    <FlatList
      data={books}
      keyExtractor={(book) => String(book.id)}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header}
      ListEmptyComponent={<Text>Книг поки немає</Text>}
      renderItem={({ item }) => (
        <Pressable style={styles.card} onPress={() => toggleRead(item)}>
          <Text style={styles.bold}>{item.title}</Text>
          <Text>{item.author}</Text>
          <Text>{item.genre}</Text>
          <Text style={{ color: item.is_read ? '#15803d' : '#b45309' }}>
            {item.is_read ? 'Прочитано' : 'У планах'}
          </Text>
          <Button label="Видалити" color="#b91c1c" onPress={() => deleteBook(item.id)} />
        </Pressable>
      )}
    />
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.flex}>
        <SQLiteProvider databaseName="library.db" onInit={initDb}>
          <Library />
        </SQLiteProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: 16, gap: 10 },
  gap: { gap: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  heading: { fontSize: 26, fontWeight: 'bold' },
  bold: { fontWeight: 'bold', fontSize: 16 },
  input: { borderWidth: 1, borderColor: '#94a3b8', borderRadius: 8, padding: 10 },
  chip: { borderWidth: 1, borderColor: '#1d4ed8', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  chipActive: { backgroundColor: '#1d4ed8' },
  button: { borderRadius: 8, padding: 12, alignItems: 'center' },
  white: { color: '#fff' },
  card: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 12, padding: 12, gap: 4 },
});
