const products = [
  { id: 1, name: 'Product A', price: 100 },
  { id: 2, name: 'Product B', price: 150 },
  { id: 3, name: 'Product C', price: 200 },
];

export default function App() {
  const listproducts = products.map(products =>
    <li 
      key={products.id}>{products.name} - ${products.price}
    </li>
  )
  return (
    <div>
      <h1>Product List</h1>
      <ul>
        {listproducts}
      </ul>
    </div>
  );
}
