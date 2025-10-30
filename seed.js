const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./db.sqlite');

const products = [
    {name:"Sản phẩm 1", price:100000, img:"sp1.jpg"},
    {name:"Sản phẩm 2", price:200000, img:"sp2.jpg"},
    {name:"Sản phẩm 3", price:150000, img:"sp3.jpg"},
];

products.forEach(p=>{
    db.run(`INSERT INTO products(name,price,img) VALUES(?,?,?)`, [p.name,p.price,p.img]);
});
console.log("Seed xong!");